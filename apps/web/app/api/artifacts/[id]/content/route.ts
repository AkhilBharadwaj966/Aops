import { NextResponse } from 'next/server';
import prisma from '../../../../../lib/prisma';
import fs from 'node:fs';
import path from 'node:path';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const a = await prisma.artifact.findUnique({ where: { id: params.id } });
    if (!a) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const root = path.resolve(process.cwd(), '..', '..');
    const file = path.isAbsolute(a.path) ? a.path : path.join(root, a.path);
    const stat = fs.statSync(file);
    if (stat.size > 2_000_000) {
      return NextResponse.json({ tooLarge: true, size: stat.size, path: a.path });
    }
    const text = fs.readFileSync(file, 'utf8');
    return new Response(text, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
