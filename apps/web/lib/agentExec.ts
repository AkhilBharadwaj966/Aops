import prisma from "./prisma";
import { capabilityRegistry } from "./agentRegistry";

export async function executeAgentRun({ runId, rootAgentId, payload }: { runId: string; rootAgentId: string; payload?: any }) {
  async function execAgent(agentId: string, input: any) {
    const agent = await prisma.agent.findUnique({ where: { id: agentId } });
    if (!agent || !agent.isEnabled) return input;

    const step = await prisma.step.create({ data: { runId, agentId, status: "running", attempt: 1 } });

    try {
      const runner = capabilityRegistry[agent.capabilityKey];
      if (!runner) throw new Error(`No capability runner for ${agent.capabilityKey}`);

      const cfg = typeof (agent as any).configJson === 'string' ? JSON.parse((agent as any).configJson as any) : (agent as any).configJson;
      const out = await runner({ runId, projectId: agent.projectId }, input, cfg, agent.model || undefined, agent.systemPrompt || undefined);

      if (out.artifacts?.length) {
        for (const a of out.artifacts) {
          await prisma.artifact.create({
            data: {
              runId,
              agentId: agent.id,
              type: a.type || "json",
              storage: a.storage || "local",
              path: a.path || `local://artifact_${Date.now()}.json`,
              words: a.words || null,
              metadata: JSON.stringify(a.metadata || {}),
              status: "draft",
            }
          });
        }
      }

      const tokensIn = Number((out as any)?.metrics?.tokensIn || 0);
      const tokensOut = Number((out as any)?.metrics?.tokensOut || 0);
      const costUsd = Number((out as any)?.metrics?.costUsd || 0);

      await prisma.step.update({
        where: { id: step.id },
        data: {
          status: "succeeded",
          metricsJson: JSON.stringify(out.metrics || {}),
          tokenInput: BigInt(tokensIn),
          tokenOutput: BigInt(tokensOut),
          costUsd: new (prisma as any).Prisma.Decimal(costUsd)
        }
      });

      const kids = await prisma.agentEdge.findMany({ where: { parentId: agent.id }, orderBy: { orderIndex: "asc" } });
      let carry = out?.data ?? input;
      for (const k of kids) {
        carry = await execAgent(k.childId, { ...carry, payload });
      }
      return carry;
    } catch (e: any) {
      await prisma.step.update({ where: { id: step.id }, data: { status: "failed", errorMessage: String(e?.message || e) } });
      throw e;
    }
  }

  return execAgent(rootAgentId, { payload });
}
