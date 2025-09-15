// Using plain anchors for maximum server-compat

async function getAgents() {
  const base = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const res = await fetch(`${base}/api/agents`, { cache: "no-store" });
  return res.json();
}
async function getProjects() {
  const base = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const res = await fetch(`${base}/api/projects`, { cache: "no-store" }).catch(() => null);
  return res?.ok ? res.json() : [];
}

export default async function AgentsPage() {
  const [agents, projects] = await Promise.all([getAgents(), getProjects()]);
  const projectId = projects?.[0]?.id;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-4">Agents</h1>
      <form className="flex flex-col gap-2 mb-4 max-w-xl" action="/api/agents" method="post">
        <input type="hidden" name="projectId" defaultValue={projectId} />
        <input name="name" placeholder="Name" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
        <input name="capabilityKey" placeholder="Capability (e.g., gen.cards or llm.call)" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
        <input name="model" placeholder="Model (e.g., gpt-4o-mini)" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
        <textarea name="systemPrompt" placeholder="System prompt (optional)" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700"></textarea>
        <input name="tools" placeholder="Tools (JSON array or comma-separated)" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
        <input name="configJson" placeholder="Config (JSON object or comma-separated keys)" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
        <button className="px-3 py-1 rounded bg-green-600 text-white">Create</button>
      </form>

      <table className="w-full text-left">
        <thead><tr className="text-sm text-neutral-400"><th>Name</th><th>Capability</th><th>Model</th><th>Enabled</th><th>Actions</th></tr></thead>
        <tbody>
          {agents.map((a: any) => (
            <tr key={a.id} className="border-t border-neutral-800">
              <td className="py-2"><a href={`/agents/${a.id}`} className="underline">{a.name}</a></td>
              <td className="py-2">{a.capabilityKey}</td>
              <td className="py-2">{a.model || '-'}</td>
              <td className="py-2">{a.isEnabled ? 'true' : 'false'}</td>
              <td className="py-2 flex gap-2">
                <form action="/api/agent-runs" method="post">
                  <input type="hidden" name="projectId" defaultValue={projectId} />
                  <input type="hidden" name="agentId" defaultValue={a.id} />
                  <button className="px-2 py-1 rounded bg-blue-600 text-white text-sm">Start</button>
                </form>
                <form action={`/api/agents/${a.id}`} method="post">
                  <input type="hidden" name="_method" value="PATCH" />
                  <input type="hidden" name="isEnabled" value={a.isEnabled ? 'false' : 'true'} />
                  <button className="px-2 py-1 rounded bg-yellow-600 text-white text-sm">{a.isEnabled ? 'Disable' : 'Enable'}</button>
                </form>
                <a href={`/agents/${a.id}`} className="px-2 py-1 rounded bg-neutral-700 text-white text-sm">Add Child</a>
                <form action={`/api/agents/${a.id}`} method="post">
                  <input type="hidden" name="_method" value="DELETE" />
                  <button className="px-2 py-1 rounded bg-red-600 text-white text-sm">Delete</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
