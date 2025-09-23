import { NextResponse } from 'next/server';
import prisma from '../../../../../lib/prisma';

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const steps = await prisma.step.findMany({ where: { runId: params.id, deadLetter: true } });
    let ok = 0; let fail = 0;
    for (const s of steps) {
      try {
        await prisma.step.update({ where: { id: s.id }, data: { status: 'queued', deadLetter: false, nextRunAt: new Date(), attempt: (s.attempt || 1) + 1, lockedAt: null, lockOwner: null } });
        ok++;
      } catch { fail++; }
    }
    return NextResponse.json({ ok, fail });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

