import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId") || undefined;
  const agents = await prisma.agent.findMany({
    where: { projectId },
    include: { children: true, parents: true },
    orderBy: [{ name: "asc" }]
  });
  return NextResponse.json(agents);
}

export async function POST(req: Request) {
  const isForm = (req.headers.get("content-type") || "").includes("application/x-www-form-urlencoded");
  let body: any = {};
  if (isForm) {
    const form = await req.formData();
    form.forEach((v, k) => { (body as any)[k] = v; });
  } else {
    body = await req.json().catch(() => ({}));
  }
  const { projectId, name, description, capabilityKey, model, systemPrompt, tools, configJson, secretEnvVar, isComposite } = body || {};
  if (!projectId || !name || !capabilityKey) return NextResponse.json({ error: "projectId, name, capabilityKey required" }, { status: 400 });
  const toolsVal = Array.isArray(tools) ? tools.join(',') : (tools || "");
  const cfgVal = typeof configJson === 'string' ? configJson : JSON.stringify(configJson || {});
  const agent = await prisma.agent.create({ data: { projectId, name, description, capabilityKey, model, systemPrompt, tools: toolsVal, configJson: cfgVal, secretEnvVar, isComposite: !!isComposite } });
  return NextResponse.json(agent);
}
