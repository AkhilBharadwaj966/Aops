"use client";
import useSWR from 'swr';
import { StepList } from '../../../components/StepList';
import { ArtifactList } from '../../../components/ArtifactList';
import Link from 'next/link';
import Breadcrumbs from '../../../components/Breadcrumbs';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function RunDetail({ params }: { params: { id: string } }) {
  const { data } = useSWR(`/api/runs/${params.id}`, fetcher, {
    refreshInterval: (d) => (d?.run?.status === 'running' ? 2000 : 0)
  });
  const run = data?.run;
  return (
    <div className="container">
      <Breadcrumbs />
      <h2>Run {params.id}</h2>
      {!run && <p className="muted">Loading...</p>}
      {run && (
        <>
          <p>Status: <span className={`status ${run.status}`}>{run.status}</span> {run.haltedReason ? <span className="status failed">Halted: {run.haltedReason}</span> : null}</p>
          {run.usage && (
            <div style={{marginBottom:12}}>
              <div className="text-sm">Tokens: {run.usage.tokensUsed} / {run.usage.tokenCap || '∞'}</div>
              <div className="text-sm">Web calls: {run.usage.webUsed} / {run.usage.webCap || '∞'}</div>
              {run.analytics && (
                <div className="text-sm">Cost/approved: {run.analytics.costPerApproved?.toFixed?.(4) || 0} | Citation coverage: {Math.round((run.analytics.citationCoverage||0)*100)}%</div>
              )}
            </div>
          )}
          <div className="grid">
            <StepList steps={run.steps || []} />
            <ArtifactList runId={params.id} />
          </div>
        </>
      )}
    </div>
  );
}
