import { PrismaClient } from '@prisma/client';
import path from 'node:path';

// Ensure DATABASE_URL resolves to repo_root/data/app.db for SQLite
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:./') || process.env.DATABASE_URL.startsWith('file:data')) {
  const root = path.resolve(process.cwd(), '..', '..');
  const dbPath = path.join(root, 'data', 'app.db');
  process.env.DATABASE_URL = `file:${dbPath}`;
}

const globalForPrisma = global as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: ['warn', 'error']
});

if (!globalForPrisma.prisma) {
  globalForPrisma.prisma = prisma;
  // Apply SQLite PRAGMAs (use queryRaw to allow result rows)
  prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;').catch(() => {});
  prisma.$queryRawUnsafe('PRAGMA synchronous=NORMAL;').catch(() => {});
  prisma.$queryRawUnsafe('PRAGMA busy_timeout=5000;').catch(() => {});
  // start background scheduler once
  import('./scheduler').then(m => m.startDailyScheduler()).catch(()=>{});
  // try resuming any running runs on boot (best-effort)
  import('./orchestrator').then(async (m) => {
    // Mark timed-out steps as dead-letter before resuming
    try {
      const running = await prisma.step.findMany({ where: { status: 'running' } });
      const now = Date.now();
      for (const s of running) {
        const lockedAt = s.lockedAt ? new Date(String(s.lockedAt)).getTime() : 0;
        const timeoutMs = (s.timeoutSec || 600) * 1000;
        if (!lockedAt || now - lockedAt > timeoutMs) {
          await prisma.step.update({ where: { id: s.id }, data: { status: 'failed', deadLetter: true, deadLetterReason: 'timeout', errorMessage: s.errorMessage || 'lock_timeout' } });
        }
      }
    } catch {}
    const runs = await prisma.run.findMany({ where: { status: 'running' } });
    for (const r of runs) { try { m.orchestrator.startRun(r.id); } catch {} }
  }).catch(()=>{});
}

export default prisma;
