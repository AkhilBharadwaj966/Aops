"use client";
import useSWR from 'swr';
import { useEffect, useMemo, useState } from 'react';

const fetcher = (url: string) => fetch(url).then(r=>r.json());

export default function AgentGraph() {
  const [projectId, setProjectId] = useState<string>('');
  const { data: projects } = useSWR('/api/projects', fetcher);
  useEffect(()=>{ if (projects && projects[0]) setProjectId(projects[0].id); }, [projects]);
  const { data, mutate } = useSWR(projectId ? `/api/agents?projectId=${projectId}` : null, fetcher, { refreshInterval: 2000 });
  const agents = data || [];
  const edges = useMemo(()=>[].concat(...agents.map((a:any)=>a.children||[])), [agents]);
  const byId = useMemo(()=>{ const m:any={}; agents.forEach((a:any)=>m[a.id]=a); return m; }, [agents]);

  async function addEdge(parentId: string, childId: string, orderIndex: number) {
    const res = await fetch('/api/agent-edges', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ parentId, childId, orderIndex }) });
    if (!res.ok) alert('Failed to add edge'); else mutate();
  }
  async function removeEdge(id: string) {
    if (!confirm('Remove this edge?')) return;
    const res = await fetch(`/api/agent-edges/${id}`, { method:'DELETE' });
    if (!res.ok) alert('Failed to remove edge'); else mutate();
  }
  async function reorderEdge(id: string, orderIndex: number) {
    // no dedicated reorder endpoint; delete and recreate with new index
    const e = edges.find((x:any)=>x.id===id);
    if (!e) return;
    await fetch(`/api/agent-edges/${id}`, { method:'DELETE' });
    await addEdge(e.parentId, e.childId, orderIndex);
  }
  async function duplicateAgent(id: string) {
    const res = await fetch(`/api/agents/${id}/duplicate`, { method:'POST' });
    if (!res.ok) alert('Duplicate failed'); else mutate();
  }
  async function toggleAgent(a: any) {
    await fetch(`/api/agents/${a.id}`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ isEnabled: !a.isEnabled }) });
    mutate();
  }

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-1">
        <div className="text-sm text-neutral-400"><a className="underline" href="/">Dashboard</a> <span className="text-neutral-500">&gt;</span> <a className="underline" href="/agents">Agents</a> <span className="text-neutral-500">&gt;</span> <span className="text-neutral-300">Graph</span></div>
      </div>
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-xl">Agent Graph</h1>
        <div className="text-sm flex gap-3"><a href="/">Dashboard</a><a href="/agents">Agents</a></div>
      </div>
      <div className="grid" style={{ gridTemplateColumns:'1fr 1fr', gap: 16 }}>
        <div>
          <h3>Nodes</h3>
          <ul>
            {agents.map((a:any)=> (
              <li key={a.id} className="flex items-center gap-2 py-1">
                <span title={a.id}>{a.name}</span>
                <span className="text-xs text-neutral-400">[{a.capabilityKey}]</span>
                {a.isComposite ? <span title="Composite">🧩</span> : <span title="Leaf">🔹</span>}
                {a.isEnabled ? <span title="Enabled">✅</span> : <span title="Disabled">🚫</span>}
                <a className="underline text-xs" href={`/agents/${a.id}`}>Open</a>
                <button className="text-xs" onClick={()=>toggleAgent(a)}>{a.isEnabled ? 'Disable' : 'Enable'}</button>
                <button className="text-xs" onClick={()=>duplicateAgent(a.id)}>Duplicate</button>
                <form action="/api/agent-runs" method="post" style={{ display:'inline' }}>
                  <input type="hidden" name="projectId" value={projectId} />
                  <input type="hidden" name="agentId" value={a.id} />
                  <button className="text-xs">Start</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Edges</h3>
          <table className="w-full text-left">
            <thead><tr className="text-xs text-neutral-400"><th>Parent</th><th>Child</th><th>Order</th><th></th></tr></thead>
            <tbody>
              {edges.map((e:any)=> (
                <tr key={e.id} className="border-t border-neutral-800">
                  <td className="py-1">{byId[e.parentId]?.name || e.parentId}</td>
                  <td className="py-1">{byId[e.childId]?.name || e.childId}</td>
                  <td className="py-1">
                    <input defaultValue={e.orderIndex} size={3} onBlur={(ev)=>reorderEdge(e.id, Number((ev.target as HTMLInputElement).value||0))} className="px-1 py-0.5 bg-neutral-900 border border-neutral-700 rounded" />
                  </td>
                  <td className="py-1">
                    <button onClick={()=>removeEdge(e.id)} className="text-xs">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h4 className="mt-3">Add Edge</h4>
          <EdgeForm agents={agents} onAdd={(p:string,c:string,o:number)=>addEdge(p,c,o)} />
        </div>
      </div>
      <p className="text-xs text-neutral-400 mt-4">Note: Cycle edges are blocked; deletions here remove edges only (not agents).</p>
    </div>
  );
}

function EdgeForm({ agents, onAdd }: any) {
  const [p,setP] = useState('');
  const [c,setC] = useState('');
  const [o,setO] = useState(0);
  return (
    <div className="flex items-center gap-2">
      <select value={p} onChange={e=>setP(e.target.value)} className="px-2 py-1 bg-neutral-900 border border-neutral-700 rounded">
        <option value="">Parent</option>
        {agents.map((a:any)=> <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <select value={c} onChange={e=>setC(e.target.value)} className="px-2 py-1 bg-neutral-900 border border-neutral-700 rounded">
        <option value="">Child</option>
        {agents.map((a:any)=> <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <input value={o} onChange={e=>setO(Number(e.target.value||0))} className="px-2 py-1 bg-neutral-900 border border-neutral-700 rounded" size={3} />
      <button onClick={()=>{ if(p&&c) onAdd(p,c,o); }} className="px-2 py-1 bg-green-600 text-white rounded">Add</button>
    </div>
  );
}
