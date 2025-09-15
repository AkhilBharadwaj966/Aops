import prisma from "../../../lib/prisma";

export default async function AgentDetail({ params }: { params: { id: string } }) {
  const agent = await prisma.agent.findUnique({ where: { id: params.id }, include: { children: { include: { child: true }, orderBy: { orderIndex: 'asc' } } } });
  if (!agent) {
    return <div className="p-6"><p>Agent not found.</p><a href="/agents" className="underline">Back</a></div>;
  }
  const projects = await prisma.project.findMany({ take: 1 });
  const projectId = projects[0]?.id;
  // Stats: steps count and last run
  const steps = await prisma.step.findMany({ where: { agentId: agent.id }, orderBy: { startedAt: 'desc' }, take: 1 });
  const lastRun = steps[0]?.startedAt || null;
  const total = await prisma.step.count({ where: { agentId: agent.id } });
  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">Agent: {agent.name}</h1>
        <div className="flex gap-4 text-sm">
          <a href="/agents" className="underline">Agents</a>
          <a href="/" className="underline">Dashboard</a>
        </div>
      </div>

      <div className="mb-6">
        <h2 className="text-xl mb-2">Details</h2>
        <p>Capability: <b>{agent.capabilityKey}</b></p>
        <p>Model: <b>{agent.model || '-'}</b></p>
        <p>System Prompt: <code>{agent.systemPrompt || '-'}</code></p>
        <p>Enabled: <b>{agent.isEnabled ? 'true' : 'false'}</b></p>
        <p>Tools: <code>{agent.tools || '-'}</code></p>
        <p>Config: <code>{agent.configJson}</code></p>
        <p>Exec samples: <b>{total}</b> Last run: <b>{lastRun ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }).format(new Date(lastRun)) : '-'}</b></p>
      </div>

      <div className="mb-6">
        <h2 className="text-xl mb-2">Edit</h2>
        <form action={`/api/agents/${agent.id}`} method="post" className="grid gap-2 max-w-xl">
          <input type="hidden" name="_method" value="PATCH" />
          <label>Name <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="name" defaultValue={agent.name} /></label>
          <label>Capability <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="capabilityKey" defaultValue={agent.capabilityKey} /></label>
          <label>Model <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="model" defaultValue={agent.model || ''} /></label>
          <label>System Prompt <textarea className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="systemPrompt" defaultValue={agent.systemPrompt || ''}></textarea></label>
          <label>Enabled <select name="isEnabled" defaultValue={agent.isEnabled ? 'true' : 'false'} className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700"><option value="true">true</option><option value="false">false</option></select></label>
          <label>Tools <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="tools" placeholder="JSON array or comma-separated (e.g., retrieval,web)" defaultValue={agent.tools || ''} /></label>
          <label>Config JSON <textarea className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="configJson" placeholder='JSON object or comma-separated keys (e.g., key1,key2)' defaultValue={agent.configJson}></textarea></label>
          <button className="px-3 py-2 rounded bg-blue-600 text-white">Save</button>
        </form>
      </div>

      <div className="mb-6">
        <h2 className="text-xl mb-2">Children</h2>
        <table className="w-full text-left">
          <thead><tr className="text-sm text-neutral-400"><th>Order</th><th>Name</th><th>Capability</th></tr></thead>
          <tbody>
            {agent.children.sort((a:any,b:any)=>a.orderIndex-b.orderIndex).map((e:any) => (
              <tr key={e.id} className="border-t border-neutral-800"><td className="py-2">{e.orderIndex}</td><td className="py-2">{e.child?.name}</td><td className="py-2">{e.child?.capabilityKey}</td></tr>
            ))}
          </tbody>
        </table>
        <form action="/api/agent-edges" method="post" className="flex gap-2 mt-3">
          <input type="hidden" name="parentId" defaultValue={agent.id} />
          <input name="childId" placeholder="Child Agent ID" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
          <input name="orderIndex" placeholder="Order" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
          <button className="px-3 py-1 rounded bg-green-600 text-white">Add Child</button>
        </form>
      </div>

      <div className="mb-6">
        <h2 className="text-xl mb-2">Start</h2>
        <form action="/api/agent-runs" method="post" className="flex gap-2">
          <input type="hidden" name="projectId" defaultValue={projectId} />
          <input type="hidden" name="agentId" defaultValue={agent.id} />
          <button className="px-3 py-2 rounded bg-indigo-600 text-white">Start Run</button>
        </form>
      </div>
    </div>
  );
}
