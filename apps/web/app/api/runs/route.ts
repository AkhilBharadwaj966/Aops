import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '../../../lib/prisma';

const CreateRunSchema = z.object({
  projectId: z.string().uuid(),
  workflowName: z.string(),
  version: z.number().int().default(1),
  payload: z.any().optional()
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId');
    if (!projectId) return NextResponse.json({ error: 'projectId required' }, { status: 400 });
    const statuses = (searchParams.getAll('status') || []).filter(Boolean);
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const where: any = { projectId };
    if (statuses.length) where.status = { in: statuses };
    if (from || to) where.startedAt = { gte: from ? new Date(from) : undefined, lte: to ? new Date(to) : undefined };
    const rows = await prisma.run.findMany({ where, orderBy: { startedAt: 'desc' }, take: 200 });
    const runs = rows.map((r: any) => ({
      ...r,
      tokenInput: Number(r.tokenInput || 0),
      tokenOutput: Number(r.tokenOutput || 0),
      costUsd: typeof r.costUsd === 'object' && r.costUsd !== null && 'toNumber' in r.costUsd ? (r.costUsd as any).toNumber() : Number(r.costUsd || 0)
    }));
    return NextResponse.json({ runs });
  } catch (err: any) {
    console.error('GET /api/runs error', err);
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = CreateRunSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const { projectId, workflowName, version, payload } = parsed.data;
    const workflow = await prisma.workflow.findFirst({ where: { projectId, name: workflowName, version }, include: { nodes: true } });
    if (!workflow) return NextResponse.json({ error: 'workflow not found' }, { status: 404 });

    // Create run
    const run = await prisma.run.create({ data: { projectId, workflowId: workflow.id, workflowVersion: workflow.version, status: 'queued', meta: JSON.stringify({ payload }) } });
    // Kick orchestrator
    const { orchestrator } = await import('../../../lib/orchestrator');
    orchestrator.startRun(run.id);
    return NextResponse.json({ runId: run.id });
  } catch (err: any) {
    console.error('POST /api/runs error', err);
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 });
  }
}
