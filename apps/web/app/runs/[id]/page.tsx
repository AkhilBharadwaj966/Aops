"use client";
import useSWR from 'swr';
import { StepList } from '../../../components/StepList';
import { ArtifactList } from '../../../components/ArtifactList';
import Link from 'next/link';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function RunDetail({ params }: { params: { id: string } }) {
  const { data } = useSWR(`/api/runs/${params.id}`, fetcher, {
    refreshInterval: (d) => (d?.run?.status === 'running' ? 2000 : 0)
  });
  const run = data?.run;
  return (
    <div className="container">
      <p><Link href="/">← Back</Link></p>
      <h2>Run {params.id}</h2>
      {!run && <p className="muted">Loading...</p>}
      {run && (
        <>
          <p>Status: <span className={`status ${run.status}`}>{run.status}</span> {run.haltedReason ? <span className="status failed">Halted: {run.haltedReason}</span> : null}</p>
          <div className="grid">
            <StepList steps={run.steps || []} />
            <ArtifactList runId={params.id} />
          </div>
        </>
      )}
    </div>
  );
}
