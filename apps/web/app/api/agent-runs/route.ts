import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";
import { executeAgentRun } from "../../../lib/agentExec";

export async function POST(req: Request) {
  const isForm = (req.headers.get("content-type") || "").includes("application/x-www-form-urlencoded");
  let body: any = {};
  if (isForm) {
    const form = await req.formData();
    form.forEach((v, k) => { (body as any)[k] = v; });
  } else {
    body = await req.json().catch(() => ({}));
  }
  const { projectId, agentId, payload } = body || {};
  if (!projectId || !agentId) return NextResponse.json({ error: "projectId and agentId required" }, { status: 400 });

  const run = await prisma.run.create({ data: { projectId, rootAgentId: agentId, status: "running", meta: JSON.stringify(payload || {}) } });

  setTimeout(async () => {
    try {
      await executeAgentRun({ runId: run.id, rootAgentId: agentId, payload });
      // Aggregate tokens after completion
      const steps = await prisma.step.findMany({ where: { runId: run.id } });
      const totIn = steps.reduce((a: number, s: any) => a + Number(s.tokenInput || 0), 0);
      const totOut = steps.reduce((a: number, s: any) => a + Number(s.tokenOutput || 0), 0);
      await prisma.run.update({ where: { id: run.id }, data: { status: "succeeded", finishedAt: new Date(), tokenInput: BigInt(totIn), tokenOutput: BigInt(totOut) } });
    } catch (e) {
      await prisma.run.update({ where: { id: run.id }, data: { status: "failed", finishedAt: new Date(), haltedReason: String((e as any)?.message || e) } });
    }
  }, 0);
  if (isForm) {
    return NextResponse.redirect(new URL(`/runs/${run.id}`, req.url));
  }
  return NextResponse.json({ runId: run.id });
}
