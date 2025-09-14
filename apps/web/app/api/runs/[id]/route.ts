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
    return NextResponse.json({ run: toPlain(runRaw) });
  } catch (err: any) {
    console.error('GET /api/runs/:id error', err);
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 });
  }
}
