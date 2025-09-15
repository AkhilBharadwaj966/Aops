import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const a = await prisma.agent.findUnique({ where: { id: params.id }, include: { children: { include: { child: true } }, parents: { include: { parent: true } } } });
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(a);
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const isForm = (req.headers.get("content-type") || "").includes("application/x-www-form-urlencoded");
  let body: any = {};
  if (isForm) {
    const form = await req.formData();
    form.forEach((v, k) => { (body as any)[k] = v; });
  } else {
    body = await req.json().catch(() => ({}));
  }
  const data: any = {};
  for (const k of ["name","description","capabilityKey","model","systemPrompt","tools","configJson","secretEnvVar","isComposite","isEnabled"]) {
    if (k in body) {
      if (k === 'tools') data[k] = Array.isArray((body as any)[k]) ? (body as any)[k].join(',') : (body as any)[k];
      else if (k === 'configJson') data[k] = typeof (body as any)[k] === 'string' ? (body as any)[k] : JSON.stringify((body as any)[k] || {});
      else data[k] = (body as any)[k];
    }
  }
  const a = await prisma.agent.update({ where: { id: params.id }, data });
  if (isForm) {
    return NextResponse.redirect(new URL(`/agents/${a.id}`, req.url));
  }
  return NextResponse.json(a);
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const running = await prisma.step.count({ where: { agentId: params.id, status: { in: ["running","queued","retrying"] } } });
  if (running > 0) return NextResponse.json({ error: "Agent is referenced by active steps" }, { status: 409 });
  await prisma.agentEdge.deleteMany({ where: { OR: [{ parentId: params.id }, { childId: params.id }] } });
  await prisma.agent.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}

export async function POST(req: Request, ctx: any) {
  const form = await req.formData();
  const method = form.get("_method");
  if (method === "DELETE") {
    return await DELETE(req, ctx);
  }
  if (method === "PATCH") {
    // Reuse PATCH logic
    const headers = new Headers(req.headers);
    headers.set('content-type', 'application/x-www-form-urlencoded');
    return await PATCH(req, ctx);
  }
  return NextResponse.json({ error: "Unsupported" }, { status: 400 });
}
