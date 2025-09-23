import { NextResponse } from 'next/server';
import prisma from '../../../../lib/prisma';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(()=>({}));
    const { ids, isEnabled } = body || {};
    if (!Array.isArray(ids) || typeof isEnabled === 'undefined') return NextResponse.json({ error: 'ids (array) and isEnabled required' }, { status: 400 });
    const results: any[] = [];
    for (const id of ids) {
      try { await prisma.agent.update({ where: { id }, data: { isEnabled: !!isEnabled } }); results.push({ id, ok: true }); }
      catch (e: any) { results.push({ id, ok: false, error: String(e?.message || e) }); }
    }
    return NextResponse.json({ results });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

