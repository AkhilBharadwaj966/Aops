import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { parentId, childId, orderIndex, conditionJson } = body || {};
  if (!parentId || !childId) return NextResponse.json({ error: "parentId and childId required" }, { status: 400 });
  const cond = typeof conditionJson === 'string' ? conditionJson : JSON.stringify(conditionJson || {});
  const edge = await prisma.agentEdge.create({ data: { parentId, childId, orderIndex: orderIndex ?? 0, conditionJson: cond } });
  return NextResponse.json(edge);
}
