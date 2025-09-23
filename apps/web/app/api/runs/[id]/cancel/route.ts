import { NextResponse } from 'next/server';
import prisma from '../../../../../lib/prisma';

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const run = await prisma.run.findUnique({ where: { id: params.id } });
    if (!run) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    await prisma.run.update({ where: { id: params.id }, data: { status: 'cancelled', haltedReason: 'cancelled_by_operator' } });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

