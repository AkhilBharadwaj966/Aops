"use client";
export function StepList({ steps }: { steps: any[] }) {
  return (
    <div>
      <h3>Steps</h3>
      <table>
        <thead>
          <tr>
            <th>Lineage</th>
            <th>Attempt</th>
            <th>Status</th>
            <th>Lock</th>
            <th>Latency</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s) => (
            <tr key={s.id}>
              <td>{s.node?.name ? `node:${s.node?.name}` : (s.agentId ? `agent:${s.agentId}` : '-')}</td>
              <td>{s.attempt}</td>
              <td><span className={`status ${s.status}`}>{s.status}</span></td>
              <td>{s.lockOwner ? `${s.lockOwner}@${s.timeoutSec || ''}` : '-'}</td>
              <td>{s.latencyMs ? `${s.latencyMs} ms` : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
