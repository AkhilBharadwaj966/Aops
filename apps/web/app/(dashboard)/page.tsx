import prisma from '../../lib/prisma';
import { RunTable } from '../../components/RunTable';
import Breadcrumbs from '../../components/Breadcrumbs';

export default async function Page() {
  const project = await prisma.project.findFirst({});
  await prisma.run.findMany({}); // warmup
  if (!project) {
    return (
      <div className="container">
        <h1>Operator Console</h1>
        <p>No project found. Run seed to create demo data.</p>
      </div>
    );
  }
  const rows = await prisma.run.findMany({ where: { projectId: project.id }, orderBy: { startedAt: 'desc' }, take: 50 });
  const runs = rows.map((r: any) => ({
    ...r,
    tokenInput: Number(r.tokenInput || 0),
    tokenOutput: Number(r.tokenOutput || 0),
    costUsd: typeof r.costUsd === 'object' && r.costUsd !== null && 'toNumber' in r.costUsd ? (r.costUsd as any).toNumber() : Number(r.costUsd || 0),
  }));
  // Today's reviews tile: count from srs_cards
  const now = new Date();
  const dueCount = await prisma.srs_cards.count({ where: { projectId: project.id, dueAt: { lte: now } } }).catch(()=>0);

  return (
    <div className="container">
      <Breadcrumbs />
      <h1>Operator Console</h1>
      <div style={{ display:'flex', gap: 12, alignItems:'center' }}>
        <a href="/agents" className="underline text-sm text-neutral-400">Agents</a>
        <a href="/agents/graph" className="underline text-sm text-neutral-400">Graph</a>
        <span className="text-sm">Today’s reviews: <b>{dueCount}</b></span>
      </div>
      <p className="muted">Demo Project: {project.name}</p>
      <RunTable projectId={project.id} runs={runs} />
    </div>
  );
}
