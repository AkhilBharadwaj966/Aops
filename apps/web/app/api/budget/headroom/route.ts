import { NextResponse } from 'next/server';
import prisma from '../../../../lib/prisma';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId');
    if (!projectId) return NextResponse.json({ error: 'projectId required' }, { status: 400 });
    const seven = new Date(Date.now() - 7*24*60*60*1000);
    const runs = await prisma.run.findMany({ where: { projectId, startedAt: { gte: seven } }, select: { id: true } });
    const steps = await prisma.step.findMany({ where: { runId: { in: runs.map(r=>r.id) } } });
    const tokensUsed = steps.reduce((a,s)=> a + Number(s.tokenInput||0) + Number(s.tokenOutput||0), 0);
    const webUsed = steps.reduce((a,s)=> a + Number(s.webCalls||0), 0);
    const budget = await prisma.budget.findFirst({ where: { projectId } });
    const caps = { tokenCap: Number(budget?.weeklyTokenCap||0), webCap: Number(budget?.weeklyWebCap||0) };
    return NextResponse.json({ tokensUsed, webUsed, ...caps });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

