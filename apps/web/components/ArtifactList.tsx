"use client";
import useSWR from 'swr';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function ArtifactList({ runId }: { runId: string }) {
  const { data, mutate } = useSWR(`/api/runs/${runId}`, fetcher, { refreshInterval: 2000 });
  const artifacts = data?.run?.artifacts ?? [];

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
              <td>{a.path}</td>
              <td>
                {a.status !== 'approved' && (
                  <button onClick={() => approve(a.id)}>Approve</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

