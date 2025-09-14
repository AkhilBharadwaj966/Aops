import { callLLM } from "./llm";
import { nodeRegistry } from "./orchestrator";

type Ctx = { runId: string; projectId: string };
type Input = { payload?: any; data?: any };
type Output = { data?: any; artifacts?: any[]; metrics?: Record<string, any> };

export const capabilityRegistry: Record<string, (ctx: Ctx, input: Input, config: any, model?: string, systemPrompt?: string) => Promise<Output>> = {
  "gen.cards": async (ctx, input, config) => nodeRegistry["gen.cards"](ctx as any, input as any, config),
  "qa.apply": async (ctx, input, config) => nodeRegistry["qa.apply"](ctx as any, input as any, config),
  "plan.coverage": async (ctx, input, config) => nodeRegistry["plan.coverage"](ctx as any, input as any, config),
  "export.anki_tsv": async (ctx, input, config) => nodeRegistry["export.anki_tsv"](ctx as any, input as any, config),
  "export.md": async (ctx, input, config) => nodeRegistry["export.md"]?.(ctx as any, input as any, config) ?? { data: {} },

  // Generic LLM caller
  "llm.call": async (_ctx, input, _config, model, systemPrompt) => {
    const prompt = input?.payload?.prompt || input?.data?.prompt || "Summarize the given text.";
    const res = await callLLM({ system: systemPrompt, prompt, model });
    return { data: { text: res.text, llmMessageId: res.id }, metrics: { costUsd: res.costUsd, tokensIn: res.tokensIn, tokensOut: res.tokensOut } };
  },

  // Composite handled by executor
  "composite": async () => ({})
};

