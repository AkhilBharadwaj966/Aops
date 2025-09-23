import prisma from "../../../lib/prisma";

function fmtIST(d?: Date | string | null) {
  if (!d) return '-';
  const dt = typeof d === 'string' ? new Date(d) : d;
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short', hour12: false }).format(dt); } catch { return String(d); }
}

export default async function AgentDetail({ params }: { params: { id: string } }) {
  const agent = await prisma.agent.findUnique({ where: { id: params.id }, include: { children: { include: { child: true }, orderBy: { orderIndex: 'asc' } } } });
  if (!agent) {
    return <div className="p-6"><p>Agent not found.</p><a href="/agents" className="underline">Back</a></div>;
  }
  const project = await prisma.project.findFirst({});
  const projectId = project?.id || '';
  const lastStep = await prisma.step.findFirst({ where: { agentId: agent.id }, orderBy: { startedAt: 'desc' } });
  const samples = await prisma.step.count({ where: { agentId: agent.id } });

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4" style={{ position:'sticky', top:0, background:'var(--bg)', zIndex:10, paddingTop:8, paddingBottom:8 }}>
        <div>
          <div className="text-sm text-neutral-400"><a href="/" className="underline">Dashboard</a> <span className="text-neutral-500">&gt;</span> <a href="/agents" className="underline">Agents</a> <span className="text-neutral-500">&gt;</span> <span className="text-neutral-300">{agent.name}</span></div>
          <h1 className="text-2xl font-semibold">Agent: {agent.name}</h1>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <form action={`/api/agents/${agent.id}`} method="post">
            <input type="hidden" name="_method" value="PATCH" />
            <input type="hidden" name="isEnabled" value={agent.isEnabled ? 'false' : 'true'} />
            <button className="px-3 py-1 rounded bg-neutral-800 text-white">{agent.isEnabled ? 'Disable' : 'Enable'}</button>
          </form>
          <a href={`/agents/graph?parentId=${agent.id}`} className="underline">Graph</a>
          <a href="/agents" className="underline">Back</a>
          <form action="/api/agent-runs" method="post">
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="agentId" value={agent.id} />
            <button className="px-3 py-1 rounded bg-indigo-600 text-white">Start Run</button>
          </form>
        </div>
      </div>

      {/* Grid */}
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: 16 }}>
        {/* Left column */}
        <div className="flex flex-col gap-4">
          {/* Overview */}
          <div className="rounded border border-neutral-800 p-4">
            <h2 className="text-lg mb-3">Overview</h2>
            <div className="text-sm" style={{ display:'grid', gridTemplateColumns:'160px 1fr', rowGap:8 }}>
              <div className="text-neutral-400">Agent ID</div>
              <div title={agent.id} style={{ overflow:'hidden', textOverflow:'ellipsis' }}>{agent.id}</div>
              <div className="text-neutral-400">Capability</div>
              <div><span className="px-2 py-0.5 rounded-full bg-neutral-800 text-xs" title={agent.capabilityKey}>{agent.capabilityKey}</span></div>
              <div className="text-neutral-400">Model</div>
              <div><span className="px-2 py-0.5 rounded-full bg-neutral-800 text-xs" title={agent.model || '-'}>{agent.model || '—'}</span></div>
              <div className="text-neutral-400">System Prompt</div>
              <div>
                {agent.systemPrompt ? <details><summary className="cursor-pointer underline text-neutral-300">Show full</summary><pre style={{ whiteSpace:'pre-wrap' }}>{agent.systemPrompt}</pre></details> : '—'}
              </div>
              <div className="text-neutral-400">Enabled</div>
              <div>{agent.isEnabled ? 'true' : 'false'}</div>
              <div className="text-neutral-400">Tools</div>
              <div title={agent.tools || ''} style={{ overflow:'hidden', textOverflow:'ellipsis' }}>{agent.tools || '—'}</div>
              <div className="text-neutral-400">Config</div>
              <div>{agent.configJson ? <details><summary className="cursor-pointer underline text-neutral-300">Show full</summary><pre style={{ whiteSpace:'pre-wrap' }}>{agent.configJson}</pre></details> : '—'}</div>
              <div className="text-neutral-400">Exec samples</div>
              <div>{samples}</div>
              <div className="text-neutral-400">Last run</div>
              <div>{fmtIST(lastStep?.startedAt)}</div>
            </div>
          </div>

          {/* Edit */}
          <div className="rounded border border-neutral-800 p-4">
            <h2 className="text-lg mb-3">Edit</h2>
            <form action={`/api/agents/${agent.id}`} method="post" className="grid gap-2" style={{ gridTemplateColumns:'160px 1fr' }}>
              <input type="hidden" name="_method" value="PATCH" />
              <label className="text-sm text-neutral-400 self-center">Name*</label>
              <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="name" defaultValue={agent.name} required />
              <label className="text-sm text-neutral-400 self-center">Capability*</label>
              <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="capabilityKey" defaultValue={agent.capabilityKey} required placeholder="gen.cards, qa.apply, llm.call, composite" />
              <label className="text-sm text-neutral-400 self-center">Model</label>
              <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="model" defaultValue={agent.model || ''} placeholder="gpt-4o-mini" />
              <label className="text-sm text-neutral-400 self-center">System Prompt</label>
              <textarea className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="systemPrompt" defaultValue={agent.systemPrompt || ''} rows={3}></textarea>
              <label className="text-xs text-neutral-500 self-start">Tools</label>
              <div>
                <input className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="tools" placeholder="JSON array or CSV (retrieval,web)" defaultValue={agent.tools || ''} />
                <div className="text-xs text-neutral-500 mt-1">Accepts JSON array or comma‑separated</div>
              </div>
              <label className="text-xs text-neutral-500 self-start">Config</label>
              <div>
                <textarea className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" name="configJson" placeholder='JSON object or comma‑separated keys (key1,key2)' defaultValue={agent.configJson} rows={3}></textarea>
                <div className="text-xs text-neutral-500 mt-1">Accepts JSON object or comma‑separated keys</div>
              </div>
              <label className="text-sm text-neutral-400 self-center">Enabled</label>
              <select name="isEnabled" defaultValue={agent.isEnabled ? 'true' : 'false'} className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700"><option value="true">true</option><option value="false">false</option></select>
              <div></div>
              <div className="flex gap-2">
                <button className="px-3 py-1 rounded bg-blue-600 text-white">Save</button>
                <a href={`/agents/${agent.id}`} className="px-3 py-1 rounded bg-neutral-800 text-white">Reset</a>
              </div>
            </form>
          </div>
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-4">
          {/* Start Run */}
          <div className="rounded border border-neutral-800 p-4">
            <h2 className="text-lg mb-3">Start Run</h2>
            <form action="/api/agent-runs" method="post" className="grid gap-2">
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="agentId" value={agent.id} />
              <label className="text-sm text-neutral-400">Payload (JSON, optional)</label>
              <textarea name="payload" placeholder='{"topic":"..."}' rows={3} className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700"></textarea>
              <details>
                <summary className="cursor-pointer underline text-neutral-300">Advanced overrides</summary>
                <label className="text-sm text-neutral-400 mt-2">Model override</label>
                <input name="model" placeholder="Optional model override" className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                <label className="text-sm text-neutral-400 mt-2">System Prompt override</label>
                <textarea name="systemPrompt" placeholder="Optional system prompt" rows={2} className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700"></textarea>
              </details>
              <button className="px-3 py-1 rounded bg-indigo-600 text-white">Start Run</button>
            </form>
          </div>

          {/* Children */}
          <div className="rounded border border-neutral-800 p-4">
            <h2 className="text-lg mb-3">Children</h2>
            <table className="w-full text-left" style={{ tableLayout:'fixed' }}>
              <thead><tr className="text-sm text-neutral-400"><th className="py-1 w-[12%]">Order</th><th className="py-1 w-[38%]">Name</th><th className="py-1 w-[30%]">Capability</th><th className="py-1 w-[20%]">Actions</th></tr></thead>
              <tbody>
                {agent.children.length === 0 && (
                  <tr><td colSpan={4} className="py-2 text-sm text-neutral-400">No children yet. Add one below.</td></tr>
                )}
                {agent.children.map((e: any, idx: number) => (
                  <tr key={e.id} className="border-t border-neutral-800">
                    <td className="py-1">{e.orderIndex}</td>
                    <td className="py-1" title={e.child?.name} style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}><a className="underline" href={`/agents/${e.child?.id}`}>{e.child?.name}</a></td>
                    <td className="py-1"><span className="px-2 py-0.5 rounded-full bg-neutral-800 text-xs" title={e.child?.capabilityKey}>{e.child?.capabilityKey}</span></td>
                    <td className="py-1">
                      <div className="flex items-center gap-2" style={{ whiteSpace:'nowrap' }}>
                        <form action={`/api/agent-edges/${e.id}`} method="post">
                          <input type="hidden" name="_method" value="DELETE" />
                          <button formaction={`/api/agent-edges/${e.id}`} formMethod="post" className="px-2 py-0.5 rounded bg-neutral-800 text-xs">Remove</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3">
              <form action="/api/agent-edges" method="post" className="grid gap-2" style={{ gridTemplateColumns:'1fr 1fr 100px' }}>
                <input type="hidden" name="parentId" value={agent.id} />
                <input name="childId" placeholder="Child agent ID" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                <input name="orderIndex" placeholder="Order" className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700" defaultValue={agent.children.length} />
                <button className="px-3 py-1 rounded bg-green-600 text-white">Add</button>
              </form>
              <div className="text-xs text-neutral-500 mt-1">Cycles are prevented; if a cycle is detected, the API returns a clear error.</div>
            </div>
          </div>

          {/* Danger zone */}
          <div className="rounded border border-neutral-800 p-4">
            <h2 className="text-lg mb-3">Danger zone</h2>
            <form action={`/api/agents/${agent.id}`} method="post">
              <input type="hidden" name="_method" value="DELETE" />
              <button className="px-3 py-1 rounded bg-red-600 text-white">Delete Agent</button>
            </form>
            <div className="text-xs text-neutral-500 mt-2">Delete is blocked when the agent is referenced by active steps.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
