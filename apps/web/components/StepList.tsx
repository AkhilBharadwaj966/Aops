"use client";
export function StepList({ steps }: { steps: any[] }) {
  return (
    <div>
      <h3>Steps</h3>
      <table>
        <thead>
          <tr>
            <th>Node</th>
            <th>Attempt</th>
            <th>Status</th>
            <th>Latency</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s) => (
            <tr key={s.id}>
              <td>{s.node?.name}</td>
              <td>{s.attempt}</td>
              <td><span className={`status ${s.status}`}>{s.status}</span></td>
              <td>{s.latencyMs ? `${s.latencyMs} ms` : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

