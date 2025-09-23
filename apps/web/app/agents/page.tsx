import prisma from "../../lib/prisma";
import AgentsList from "../../components/AgentsList";

export default async function AgentsPage() {
  const project = await prisma.project.findFirst({});
  return (
    <div className="p-6">
      <div className="mb-2 text-sm text-neutral-400"><a href="/" className="underline">Dashboard</a> <span className="text-neutral-500">&gt;</span> <span className="text-neutral-300">Agents</span></div>
      <AgentsList projectId={project?.id || ""} />
    </div>
  );
}
