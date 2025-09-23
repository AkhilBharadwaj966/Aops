import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { parentId, childId, orderIndex, conditionJson } = body || {};
  if (!parentId || !childId) return NextResponse.json({ error: "parentId and childId required" }, { status: 400 });
  // Cycle check: is parent reachable from child?
  const edges = await prisma.agentEdge.findMany();
  const adj = new Map<string, string[]>();
  for (const e of edges) { (adj.get(e.parentId) || adj.set(e.parentId, []).get(e.parentId)!).push(e.childId); }
  const seen = new Set<string>();
  const stack = [childId];
  while (stack.length) {
    const n = stack.pop()!; if (n === parentId) return NextResponse.json({ error: 'cycle_detected' }, { status: 409 });
    if (seen.has(n)) continue; seen.add(n);
    const kids = adj.get(n) || []; for (const k of kids) stack.push(k);
  }
  const cond = typeof conditionJson === 'string' ? conditionJson : JSON.stringify(conditionJson || {});
  const edge = await prisma.agentEdge.create({ data: { parentId, childId, orderIndex: orderIndex ?? 0, conditionJson: cond } });
  return NextResponse.json(edge);
}
