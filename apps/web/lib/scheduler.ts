import prisma from "./prisma";
import fs from "node:fs";
import path from "node:path";

let started = false;

export function startDailyScheduler() {
  if (started) return;
  started = true;
  const acquireLock = async (): Promise<boolean> => {
    const owner = `pid:${process.pid}`;
    const now = new Date();
    const lock = await prisma.schedulerLock.findUnique({ where: { id: 'daily_srs' } });
    if (!lock) {
      await prisma.schedulerLock.create({ data: { id: 'daily_srs', lockedAt: now, lockOwner: owner, lastStatus: 'init' } });
      return true;
    }
    // if unlocked or stale (>30m), acquire
    const stale = lock.lockedAt ? (now.getTime() - new Date(lock.lockedAt).getTime())/60000 > 30 : true;
    if (!lock.lockOwner || stale) {
      await prisma.schedulerLock.update({ where: { id: 'daily_srs' }, data: { lockedAt: now, lockOwner: owner } });
      return true;
    }
    return false;
  };

  const releaseLock = async (status: string, err?: string, ranForDate?: Date) => {
    const data: any = { lockOwner: null, lockedAt: null, lastStatus: status, updatedAt: new Date() };
    if (ranForDate) data.lastRunDate = ranForDate;
    if (err) data.lastError = err;
    await prisma.schedulerLock.update({ where: { id: 'daily_srs' }, data });
  };

  const runOnceForDate = async (forDate: Date) => {
    const t0 = Date.now();
    try {
      const projects = await prisma.project.findMany();
      let total = 0;
      for (const p of projects) {
        const due = await prisma.srs_cards.findMany({ where: { projectId: p.id, dueAt: { lte: forDate } } });
        total += due.length;
        const root = require('node:path').resolve(process.cwd(), '..', '..');
        const outDir = require('node:path').join(root, '.data', 'exports');
        try { require('node:fs').mkdirSync(outDir, { recursive: true }); } catch {}
        const file = require('node:path').join(outDir, `today_reviews_${p.id}_${forDate.toISOString().slice(0,10)}.json`);
        const summary = { projectId: p.id, count: due.length, scheduledFor: forDate.toISOString(), cards: due.map(d => ({ id: d.id, dueAt: d.dueAt })) };
        require('node:fs').writeFileSync(file, JSON.stringify(summary, null, 2));
        const run = await prisma.run.create({ data: { projectId: p.id, status: 'succeeded', startedAt: new Date(), finishedAt: new Date(), meta: JSON.stringify({ type: 'daily_srs', forDate: forDate.toISOString().slice(0,10) }) } });
        await prisma.artifact.create({ data: { runId: run.id, nodeId: null, agentId: null, type: 'json', storage: 'local', path: require('node:path').relative(root, file), words: null, status: 'draft', metadata: JSON.stringify({ kind: 'TodayReviews', count: due.length }) } });
      }
      await releaseLock('ok', undefined, forDate);
      console.log(`[scheduler] daily_srs ok total=${total} durationMs=${Date.now()-t0}`);
    } catch (e: any) {
      await releaseLock('error', String(e?.message || e));
      console.error('[scheduler] daily_srs error', e);
    }
  };

  const tick = async () => {
    try {
      const now = new Date();
      // Catch-up logic: if missed, run once
      const lock = await prisma.schedulerLock.findUnique({ where: { id: 'daily_srs' } });
      const tz = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
      const todayStr = tz.format(now);
      const lastDateStr = lock?.lastRunDate ? tz.format(new Date(lock.lastRunDate)) : null;
      const timeStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);

      if (todayStr !== lastDateStr && timeStr >= '06:30') {
        if (await acquireLock()) {
          await runOnceForDate(new Date(now));
        } else {
          console.log('[scheduler] daily_srs lock held, skipping');
        }
      } else if (timeStr === '06:30') {
        if (await acquireLock()) {
          await runOnceForDate(new Date(now));
        } else {
          console.log('[scheduler] daily_srs lock held, skipping');
        }
      }
    } catch {}
  };
  setInterval(tick, 60000); // every minute
}
