"use client";
import { useState } from "react";

export function RunTable({
  projectId,
  runs,
  onStarted,
}: {
  projectId: string;
  runs: any[];
  onStarted?: (id: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const notify = onStarted ?? (() => {});

  const fmt = (d?: string | null) => {
    if (!d) return "—";
    try {
      return new Intl.DateTimeFormat("en-GB", {
        dateStyle: "short",
        timeStyle: "medium",
        hour12: false,
        timeZone: "Asia/Kolkata",
      }).format(new Date(d));
    } catch {
      return d;
    }
  };

  async function start(name: "learning_book_to_anki" | "app_dev_mvp_week") {
    try {
      setBusy(name);
      const payload =
        name === "learning_book_to_anki"
          ? { pdfPath: "apps/web/public/demo.pdf" }
          : { idea: "Tiny MVP generator for landing pages", repo: "demo-repo" };

      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          workflowName: name,
          version: 1,
          payload,
        }),
      });
      const text = await res.text();
      let json: any = null;
      try { json = text ? JSON.parse(text) : null; } catch { /* ignore parse error */ }
      if (!res.ok) throw new Error(json?.error || text || "Failed to start run");
      if (!json?.runId) throw new Error("Missing runId in response");
      notify(json.runId);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-semibold">Runs</h2>
        <div className="flex gap-2">
          <button
            onClick={() => start("learning_book_to_anki")}
            disabled={busy !== null}
            className="rounded-md bg-blue-600 px-3 py-2 text-white disabled:opacity-60"
          >
            {busy === "learning_book_to_anki" ? "Starting…" : "Start Learning Demo"}
          </button>
          <button
            onClick={() => start("app_dev_mvp_week")}
            disabled={busy !== null}
            className="rounded-md bg-indigo-600 px-3 py-2 text-white disabled:opacity-60"
          >
            {busy === "app_dev_mvp_week" ? "Starting…" : "Start App-Dev Demo"}
          </button>
        </div>
      </div>

      <table className="w-full text-left">
        <thead>
          <tr className="text-sm text-neutral-400">
            <th className="py-2">ID</th>
            <th className="py-2">Status</th>
            <th className="py-2">Started</th>
            <th className="py-2">Finished</th>
            <th className="py-2">Tokens</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id} className="border-t border-neutral-800 text-sm">
              <td className="py-2">
                <a href={`/runs/${r.id}`} className="underline">
                  {r.id.slice(0, 8)}
                </a>
              </td>
              <td className="py-2">{r.status}</td>
              <td className="py-2">{fmt(r.startedAt)}</td>
              <td className="py-2">{fmt(r.finishedAt)}</td>
              <td className="py-2">{Number(r.tokenInput || 0) + Number(r.tokenOutput || 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
