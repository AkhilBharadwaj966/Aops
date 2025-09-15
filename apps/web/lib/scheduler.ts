import prisma from "./prisma";
import fs from "node:fs";
import path from "node:path";

let started = false;

export function startDailyScheduler() {
  if (started) return;
  started = true;
  const tick = async () => {
    try {
      const now = new Date();
      // Asia/Kolkata 06:30 trigger check
      const tzNow = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
      if (tzNow === '06:30') {
        // For each project, compute due cards today
        const projects = await prisma.project.findMany();
        for (const p of projects) {
          const due = await prisma.srs_cards.findMany({ where: { projectId: p.id, dueAt: { lte: now } } });
          const root = path.resolve(process.cwd(), '..', '..');
          const outDir = path.join(root, '.data', 'exports');
          try { fs.mkdirSync(outDir, { recursive: true }); } catch {}
          const file = path.join(outDir, `today_reviews_${p.id}_${Date.now()}.json`);
          const summary = { projectId: p.id, count: due.length, generatedAt: now.toISOString(), cards: due.map(d => ({ id: d.id, dueAt: d.dueAt })) };
          fs.writeFileSync(file, JSON.stringify(summary, null, 2));
          // store as artifact on a synthetic run? attach to latest run or standalone: create a run placeholder
          const run = await prisma.run.create({ data: { projectId: p.id, status: 'succeeded', startedAt: now, finishedAt: now, meta: JSON.stringify({ type: 'daily_srs' }) } });
          await prisma.artifact.create({ data: { runId: run.id, nodeId: null, agentId: null, type: 'json', storage: 'local', path: path.relative(root, file), words: null, status: 'draft', metadata: JSON.stringify({ kind: 'TodayReviews', count: due.length }) } });
        }
      }
    } catch {}
  };
  setInterval(tick, 60000); // every minute
}

