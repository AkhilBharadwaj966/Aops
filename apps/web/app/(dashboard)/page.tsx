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
  return (
    <div className="container">
      <h1>Operator Console</h1>
      <p className="muted">Demo Project: {project.name}</p>
      <RunTable projectId={project.id} />
    </div>
  );
}
