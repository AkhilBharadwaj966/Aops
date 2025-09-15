"use client";
"use client";
import { useState } from 'react';

export function StepList({ steps }: { steps: any[] }) {
  const [filter, setFilter] = useState<'all'|'fail'>('all');
  const items = filter==='all'? steps : steps.filter((s:any)=> s.status==='failed' || s.deadLetter);
  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <h3>Steps</h3>
        <div className="flex gap-2 text-sm">
          <button onClick={()=>setFilter('all')}>All</button>
          <button onClick={()=>setFilter('fail')}>Failed/Dead</button>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Lineage</th>
            <th>Attempt</th>
            <th>Status</th>
            <th>Lock</th>
            <th>Latency</th>
            <th>Idempotency</th>
            <th>Start</th>
            <th>End</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.id}>
              <td>{s.node?.name ? `node:${s.node?.name}` : (s.agentId ? `agent:${s.agentId}` : '-')}</td>
              <td>{s.attempt}</td>
              <td><span className={`status ${s.status}`}>{s.status}</span></td>
              <td>{s.lockOwner ? `${s.lockOwner}@${s.timeoutSec || ''}` : '-'}</td>
              <td>{s.latencyMs ? `${s.latencyMs} ms` : '-'}</td>
              <td style={{ maxWidth:180, overflow:'hidden', textOverflow:'ellipsis' }}>{s.idempotencyKey || '-'}</td>
              <td>{s.startedAt ? new Date(s.startedAt).toLocaleString('en-GB',{ timeZone:'Asia/Kolkata'}) : '-'}</td>
              <td>{s.finishedAt ? new Date(s.finishedAt).toLocaleString('en-GB',{ timeZone:'Asia/Kolkata'}) : '-'}</td>
              <td>{(s.deadLetter) ? <form action={`/api/steps/${s.id}/requeue`} method="post"><button className="text-sm">Requeue</button></form> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
