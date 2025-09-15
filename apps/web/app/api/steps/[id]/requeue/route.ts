import { NextResponse } from 'next/server';
import prisma from '../../../../../lib/prisma';

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const s = await prisma.step.findUnique({ where: { id: params.id } });
    if (!s) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    if (!s.deadLetter) return NextResponse.json({ error: 'not_deadletter' }, { status: 400 });
    const updated = await prisma.step.update({ where: { id: params.id }, data: { status: 'queued', deadLetter: false, nextRunAt: new Date(), attempt: (s.attempt || 1) + 1, lockedAt: null, lockOwner: null } });
    return NextResponse.redirect(new URL(`/runs/${s.runId}`, _req.url));
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

