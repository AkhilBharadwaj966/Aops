import { NextResponse } from "next/server";
import prisma from "../../../../../lib/prisma";

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const a = await prisma.agent.findUnique({ where: { id: params.id } });
    if (!a) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const copy = await prisma.agent.create({ data: { projectId: a.projectId, name: a.name + ' Copy', description: a.description, capabilityKey: a.capabilityKey, model: a.model, systemPrompt: a.systemPrompt, tools: a.tools, configJson: a.configJson, secretEnvVar: a.secretEnvVar, isComposite: a.isComposite, isEnabled: a.isEnabled } });
    return NextResponse.json(copy);
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

