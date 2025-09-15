import { NextResponse } from 'next/server';
import prisma from '../../../../lib/prisma';

function toPlain(value: any): any {
  const t = typeof value;
  if (t === 'bigint') return Number(value);
  if (value == null || t !== 'object') return value;
  if (typeof (value as any).toNumber === 'function') {
    try { return Number((value as any).toNumber()); } catch { /* ignore */ }
  }
  if (Array.isArray(value)) return value.map((v) => toPlain(v));
  const out: any = {};
  for (const k of Object.keys(value)) out[k] = toPlain((value as any)[k]);
  return out;
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const runRaw = await prisma.run.findUnique({
      where: { id: params.id },
      include: {
        steps: { include: { node: true }, orderBy: { startedAt: 'asc' } },
        artifacts: true
      }
    });
    if (!runRaw) return NextResponse.json({ error: 'not found' }, { status: 404 });
    // Compute usage over 7d window and simple analytics
    const sevenDaysAgo = new Date(Date.now() - 7*24*60*60*1000);
    const projectRuns = await prisma.run.findMany({ where: { projectId: runRaw.projectId, startedAt: { gte: sevenDaysAgo } }, select: { id: true } });
    const steps = await prisma.step.findMany({ where: { runId: { in: projectRuns.map(r=>r.id) } } });
    const tokensUsed = steps.reduce((a,s)=> a + Number(s.tokenInput || 0) + Number(s.tokenOutput || 0), 0);
    const webUsed = steps.reduce((a,s)=> a + Number(s.webCalls || 0), 0);
    const budget = await prisma.budget.findFirst({ where: { projectId: runRaw.projectId, OR: [{ workflowId: runRaw.workflowId }, { workflowId: null }] } });
    const usage = { tokensUsed, tokenCap: Number(budget?.weeklyTokenCap || 0), webUsed, webCap: Number(budget?.weeklyWebCap || 0) };

    // Analytics: compute p50/p95 latency grouped by type
    const groups: Record<string, any[]> = {};
    for (const s of runRaw.steps as any[]) {
      const key = s.node?.nodeType ? `node:${s.node.nodeType}` : (s.agentId ? `agent:${s.agentId}` : 'other');
      (groups[key] ||= []).push(s);
    }
    const stats = Object.entries(groups).map(([k, arr]: any) => {
      const lats = arr.map((s:any)=> Number(s.latencyMs || 0)).sort((a:number,b:number)=>a-b);
      const pick = (p:number)=> lats.length ? lats[Math.min(lats.length-1, Math.floor(p*(lats.length-1)))] : 0;
      const total = lats.reduce((a:number,b:number)=>a+b,0);
      const errors = arr.filter((s:any)=> s.status==='failed').length;
      return { key: k, count: arr.length, totalMs: total, p50: pick(0.5), p95: pick(0.95), errors };
    });

    const approved = (runRaw.artifacts as any[]).filter(a=>a.type==='anki_card_set' && a.status==='approved');
    const costUsd = Number(runRaw.costUsd || 0);
    const costPerApproved = approved.length ? costUsd / approved.length : 0;
    const citationCoverage = approved.length ? (approved.filter(a=> (a as any).citations?.length > 0).length/approved.length) : 0;

    const enriched = toPlain(runRaw);
    enriched.usage = usage;
    enriched.analytics = { groups: stats, costPerApproved, citationCoverage };
    return NextResponse.json({ run: enriched });
  } catch (err: any) {
    console.error('GET /api/runs/:id error', err);
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 });
  }
}
