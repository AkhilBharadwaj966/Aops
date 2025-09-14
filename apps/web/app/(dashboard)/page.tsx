import prisma from '../../lib/prisma';
import { RunTable } from '../../components/RunTable';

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

  return (
    <div className="container">
      <h1>Operator Console</h1>
      <a href="/agents" className="underline text-sm text-neutral-400">Agents</a>
      <p className="muted">Demo Project: {project.name}</p>
      <RunTable projectId={project.id} runs={runs} />
    </div>
  );
}
