"use client";
import useSWR from 'swr';
import Link from 'next/link';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function RunTable({ projectId }: { projectId: string }) {
  const { data, mutate } = useSWR('/api/runs?projectId=' + projectId, fetcher, { refreshInterval: 3000 });
  const runs = data?.runs ?? [];

  const startDemo = async () => {
    await fetch('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, workflowName: 'learning_book_to_anki', version: 1, payload: { pdfPath: 'apps/web/public/demo.pdf' } })
    });
    mutate();
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h2>Runs</h2>
        <button onClick={startDemo}>Start Learning Demo</button>
      </div>
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Status</th>
            <th>Started</th>
            <th>Finished</th>
            <th>Tokens</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r: any) => (
            <tr key={r.id}>
              <td><Link href={`/runs/${r.id}`}>{r.id.slice(0, 8)}</Link></td>
              <td><span className={`status ${r.status}`}>{r.status}</span></td>
              <td>{r.startedAt ? new Date(r.startedAt).toLocaleString() : '-'}</td>
              <td>{r.finishedAt ? new Date(r.finishedAt).toLocaleString() : '-'}</td>
              <td>{String(r.tokenInput)} / {String(r.tokenOutput)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

