"use client";
import useSWR from "swr";
import { useEffect, useMemo, useRef, useState } from "react";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const CAPABILITY_OPTIONS = [
  "composite",
  "llm.call",
  "gen.cards",
  "qa.apply",
  "plan.coverage",
  "export.anki_tsv",
  "export.srs",
  "ingest.pdf",
  "ingest.web",
  "gen.spec",
  "gen.scaffold",
  "gen.pr",
  "gen.tests",
  "ops.deploy",
  "gen.release_notes",
  "gen.landing_copy",
  "gen.outreach_emails",
  "Other…",
];

const MODEL_OPTIONS = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1", "Other…"];

export default function AgentsList({ projectId }: { projectId: string }) {
  const { data, mutate } = useSWR(`/api/agents?projectId=${projectId}`, fetcher, { refreshInterval: 2000 });
  const agents = data || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorTop, setErrorTop] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [capSel, setCapSel] = useState("llm.call");
  const [capOther, setCapOther] = useState("");
  const [modelSel, setModelSel] = useState("gpt-4o-mini");
  const [modelOther, setModelOther] = useState("");
  const [sysPrompt, setSysPrompt] = useState("");
  const [tools, setTools] = useState<string[]>([]);
  const [toolsInput, setToolsInput] = useState("");
  const [configJson, setConfigJson] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (modalOpen) { setTimeout(()=> nameRef.current?.focus(), 0); } }, [modalOpen]);

  function resetForm() {
    setErrorTop(null); setFieldErrors({}); setName(""); setCapSel("llm.call"); setCapOther(""); setModelSel("gpt-4o-mini"); setModelOther(""); setSysPrompt(""); setTools([]); setToolsInput(""); setConfigJson(""); setEnabled(true);
  }

  function addToolFromInput() {
    const raw = toolsInput.trim(); if (!raw) return; const parts = raw.split(",").map(s=>s.trim()).filter(Boolean);
    const next = Array.from(new Set([...tools, ...parts])); setTools(next); setToolsInput("");
  }
  function removeTool(t: string) { setTools(tools.filter(x=>x!==t)); }

  const capability = capSel === "Other…" ? capOther : capSel;
  const model = modelSel === "Other…" ? modelOther : modelSel;
  const isComposite = capability === "composite";
  const isLLM = capability === "llm.call";

  const showModel = isLLM || (!isComposite);
  const showPrompt = isLLM;

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name is required";
    if (!capability.trim()) errs.capability = "Capability is required";
    if (!projectId) errs.projectId = "Project is required";
    if (configJson.trim()) {
      try {
        if (configJson.trim().startsWith("{")) JSON.parse(configJson);
      } catch { errs.configJson = "Must be valid JSON or comma-separated keys"; }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorTop(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const payload: any = {
        projectId,
        name: name.trim(),
        capabilityKey: capability.trim(),
        model: showModel ? (model || undefined) : undefined,
        systemPrompt: showPrompt ? sysPrompt : undefined,
        tools: tools.join(","),
        configJson: configJson,
        isEnabled: enabled,
      };
      const res = await fetch('/api/agents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const json = await res.json().catch(()=>null);
      if (!res.ok) {
        if (String(json?.error||"").toLowerCase().includes("unique")) setFieldErrors({ name: "Name already in use" });
        else setErrorTop(json?.error || `Error ${res.status}`);
        return;
      }
      // Optimistically prepend
      mutate((prev: any) => [{ ...json }, ...(prev||[])], false);
      await mutate();
      resetForm();
      setModalOpen(false);
    } catch (err: any) {
      setErrorTop(String(err?.message || err));
    } finally { setSubmitting(false); }
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">Agents</h1>
        <div className="flex items-center gap-3">
          <a href="/agents/graph" className="underline text-sm">Graph</a>
          <button className="px-3 py-1 rounded bg-green-600 text-white" onClick={()=>{ resetForm(); setModalOpen(true); }}>Create New</button>
        </div>
      </div>

      {/* Table */}
      <table className="w-full text-left" style={{ tableLayout:'fixed' }}>
        <thead style={{ position:'sticky', top:0, background:'#0b0f14', zIndex:1 }}>
          <tr className="text-sm text-neutral-400">
            <th className="py-2 w-[28%]">Name</th>
            <th className="py-2 w-[18%]">Capability</th>
            <th className="py-2 w-[18%]">Model</th>
            <th className="py-2 w-[10%]">Enabled</th>
            <th className="py-2 w-[10%]">Children</th>
            <th className="py-2 w-[16%]">Actions</th>
          </tr>
        </thead>
        <tbody>
          {(agents||[]).map((a: any) => (
            <tr key={a.id} className="border-t border-neutral-800">
              <td className="py-2 pr-2" title={a.name} style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}><a href={`/agents/${a.id}`} className="underline">{a.name}</a></td>
              <td className="py-2 pr-2"><span className="px-2 py-0.5 rounded-full bg-neutral-800 text-xs" title={a.capabilityKey}>{a.capabilityKey}</span></td>
              <td className="py-2 pr-2"><span className="px-2 py-0.5 rounded-full bg-neutral-800 text-xs" title={a.model || '-'}>{a.model || '-'}</span></td>
              <td className="py-2 pr-2">
                <form action={`/api/agents/${a.id}`} method="post">
                  <input type="hidden" name="_method" value="PATCH" />
                  <input type="hidden" name="isEnabled" value={a.isEnabled ? 'false' : 'true'} />
                  <button title={a.isEnabled? 'Disable':'Enable'} className="px-3 py-1 rounded bg-neutral-800 text-white text-xs">{a.isEnabled? 'On':'Off'}</button>
                </form>
              </td>
              <td className="py-2 pr-2 text-sm"><a href={`/agents/graph?parentId=${a.id}`} className="underline">{(a.children||[]).length}</a></td>
              <td className="py-2 pr-2">
                <div className="flex items-center gap-2" style={{ whiteSpace:'nowrap' }}>
                  <form action="/api/agent-runs" method="post">
                    <input type="hidden" name="projectId" defaultValue={projectId} />
                    <input type="hidden" name="agentId" defaultValue={a.id} />
                    <button className="px-2 py-1 rounded bg-blue-600 text-white text-xs">Start</button>
                  </form>
                  <a href={`/agents/graph?parentId=${a.id}`} className="px-2 py-1 rounded bg-neutral-700 text-white text-xs">Add Child</a>
                  <form action={`/api/agents/${a.id}`} method="post" title="Delete agent">
                    <input type="hidden" name="_method" value="DELETE" />
                    <button className="px-2 py-1 rounded bg-red-600 text-white text-xs">Delete</button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Modal */}
      {modalOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="new-agent-title" style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:50 }} onKeyDown={(e)=>{ if (e.key==='Escape') setModalOpen(false); }}>
          <div style={{ background:'#0b0f14', border:'1px solid #222', borderRadius:8, width:'min(640px, 92vw)', maxHeight:'90vh', overflow:'auto' }}>
            <div className="flex items-center justify-between" style={{ padding:'12px 16px', borderBottom:'1px solid #222' }}>
              <h3 id="new-agent-title" className="text-lg">Create New Agent</h3>
              <button aria-label="Close" onClick={()=>setModalOpen(false)} className="px-2 py-1">✕</button>
            </div>
            <form onSubmit={submit} action="/api/agents" method="post" style={{ padding:'12px 16px' }}>
              {errorTop && <div className="text-sm" style={{ background:'#301b1b', color:'#ff9aa3', padding:'8px 10px', borderRadius:6, marginBottom:8 }}>{errorTop}</div>}
              <input type="hidden" name="projectId" value={projectId} />

              <div className="grid gap-3" style={{ gridTemplateColumns:'140px 1fr' }}>
                <label className="self-center text-sm text-neutral-400">Name*</label>
                <div>
                  <input ref={nameRef} name="name" maxLength={80} placeholder="e.g., App CEO" required value={name} onChange={(e)=>setName(e.target.value)} className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                  {fieldErrors.name && <div className="text-xs" style={{ color:'#ff9aa3' }}>{fieldErrors.name}</div>}
                </div>

                <label className="self-center text-sm text-neutral-400">Capability*</label>
                <div>
                  {capSel !== 'Other…' ? (
                    <select value={capSel} onChange={(e)=>setCapSel(e.target.value)} className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700">
                      {CAPABILITY_OPTIONS.map(o=> <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input value={capOther} onChange={(e)=>setCapOther(e.target.value)} placeholder="Enter capability" className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                  )}
                  {fieldErrors.capability && <div className="text-xs" style={{ color:'#ff9aa3' }}>{fieldErrors.capability}</div>}
                </div>

                {showModel && (
                  <>
                    <label className="self-center text-sm text-neutral-400">Model</label>
                    <div>
                      {modelSel !== 'Other…' ? (
                        <select value={modelSel} onChange={(e)=>setModelSel(e.target.value)} className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700">
                          {MODEL_OPTIONS.map(o=> <option key={o} value={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input value={modelOther} onChange={(e)=>setModelOther(e.target.value)} placeholder="Enter model id" className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                      )}
                    </div>
                  </>
                )}

                {showPrompt && (
                  <>
                    <label className="self-start text-sm text-neutral-400">System Prompt</label>
                    <div>
                      <textarea value={sysPrompt} onChange={(e)=>setSysPrompt(e.target.value)} rows={3} placeholder="Optional prompt" className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                      <div className="text-xs text-neutral-500 mt-1">{sysPrompt.length} characters</div>
                    </div>
                  </>
                )}

                <label className="self-start text-sm text-neutral-400">Tools</label>
                <div>
                  <div className="flex gap-2 flex-wrap mb-2">
                    {tools.map(t=> (
                      <span key={t} className="px-2 py-0.5 rounded-full bg-neutral-800 text-xs flex items-center gap-1">{t}<button aria-label={`Remove ${t}`} onClick={(e)=>{ e.preventDefault(); removeTool(t); }}>✕</button></span>
                    ))}
                  </div>
                  <input value={toolsInput} onChange={(e)=>setToolsInput(e.target.value)} onBlur={addToolFromInput} placeholder="Add tool or paste comma-separated" className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                  <div className="text-xs text-neutral-500 mt-1">Suggestions: retrieval, web, export, qa</div>
                </div>

                <label className="self-start text-xs text-neutral-500">Config JSON</label>
                <div>
                  <textarea value={configJson} onChange={(e)=>setConfigJson(e.target.value)} rows={3} placeholder='JSON object or comma-separated keys. Examples: {"k":true} or key1,key2' className="w-full px-2 py-1 rounded bg-neutral-900 border border-neutral-700" />
                  {fieldErrors.configJson && <div className="text-xs" style={{ color:'#ff9aa3' }}>{fieldErrors.configJson}</div>}
                </div>

                <label className="self-center text-sm text-neutral-400">Enabled</label>
                <div>
                  <label className="text-sm"><input type="checkbox" checked={enabled} onChange={(e)=>setEnabled(e.target.checked)} /> <span className="ml-1">Enabled</span></label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 mt-4" style={{ position:'sticky', bottom:0, background:'#0b0f14', paddingTop:8 }}>
                <button type="button" className="px-3 py-1 rounded bg-neutral-800 text-white" onClick={()=>setModalOpen(false)}>Cancel</button>
                <button disabled={submitting} className="px-3 py-1 rounded bg-green-600 text-white">{submitting ? 'Creating…' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

