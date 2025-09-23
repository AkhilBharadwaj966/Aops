"use client";
import useSWR from 'swr';
import { useState } from 'react';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function ArtifactList({ runId }: { runId: string }) {
  const { data, mutate } = useSWR(`/api/runs/${runId}`, fetcher, { refreshInterval: 2000 });
  const artifacts = data?.run?.artifacts ?? [];
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string>("");

  async function openPreview(id: string) {
    setPreviewId(id);
    const res = await fetch(`/api/artifacts/${id}/content`);
    if (!res.ok) { setPreviewText(`Error ${res.status}`); return; }
    const text = await res.text();
    setPreviewText(text);
  }

  const approve = async (id: string) => {
    await fetch('/api/approvals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ artifactId: id, decision: 'approved' }) });
    mutate();
  };

  return (
    <div>
      <h3>Artifacts</h3>
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Type</th>
            <th>Status</th>
            <th>Path</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {artifacts.map((a: any) => (
            <tr key={a.id}>
              <td>{a.id.slice(0, 8)}</td>
              <td>{a.type}</td>
              <td>{a.status}</td>
              <td>{a.path} {a.type && (
                <button style={{ marginLeft: 8 }} onClick={()=>openPreview(a.id)}>Preview</button>
              )}</td>
              <td>
                {a.status !== 'approved' && (
                  <button onClick={() => approve(a.id)}>Approve</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {previewId && (
        <div style={{ marginTop: 12, padding: 12, border: '1px solid #333', borderRadius: 8 }}>
          <div className="flex items-center justify-between">
            <h4>Preview</h4>
            <button onClick={()=>{ setPreviewId(null); setPreviewText(""); }}>Close</button>
          </div>
          <div style={{ maxHeight: 300, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{renderPreview(previewText)}</div>
        </div>
      )}
    </div>
  );
}

function renderPreview(text: string) {
  if (!text) return null;
  // detect JSON
  try { const obj = JSON.parse(text); return <pre>{JSON.stringify(obj, null, 2)}</pre>; } catch {}
  // detect TSV (simple heuristic)
  const lines = text.split(/\r?\n/);
  if (lines.length > 1 && lines[0].includes('\t')) {
    const rows = lines.slice(0, 50).map((l)=>l.split('\t'));
    return (
      <table style={{ width:'100%', borderCollapse:'collapse' }}>
        <tbody>
          {rows.map((r,i)=>(
            <tr key={i}>{r.map((c,j)=>(<td key={j} style={{ borderBottom:'1px solid #222', padding:4 }}>{c}</td>))}</tr>
          ))}
        </tbody>
      </table>
    );
  }
  // markdown: show plain text for simplicity
  return <pre>{text}</pre>;
}
