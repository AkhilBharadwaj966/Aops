import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '../../../lib/prisma';

const ApprovalSchema = z.object({
  artifactId: z.string().uuid(),
  decision: z.enum(['approved', 'rejected', 'needs_changes']),
  notes: z.string().optional(),
  reviewerId: z.string().uuid().optional()
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = ApprovalSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const { artifactId, decision, notes, reviewerId } = parsed.data;
    const reviewer = reviewerId || (await prisma.user.findFirst())?.id;
    if (!reviewer) return NextResponse.json({ error: 'no reviewer available' }, { status: 400 });
    const approval = await prisma.approval.create({ data: { artifactId, reviewerId: reviewer, decision, notes: notes || null } });
    if (decision === 'approved') await prisma.artifact.update({ where: { id: artifactId }, data: { status: 'approved' } });
    if (decision === 'rejected') await prisma.artifact.update({ where: { id: artifactId }, data: { status: 'rejected' } });
    return NextResponse.json({ approvalId: approval.id });
  } catch (err: any) {
    console.error('POST /api/approvals error', err);
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 });
  }
}
