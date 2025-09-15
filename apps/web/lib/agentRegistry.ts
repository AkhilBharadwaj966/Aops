import { callLLM } from "./llm";
import { nodeRegistry } from "./orchestrator";
import fs from "node:fs";
import path from "node:path";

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
    // Persist artifact under ./.data/exports
    const root = path.resolve(process.cwd(), '..', '..');
    const outDir = path.join(root, '.data', 'exports');
    try { fs.mkdirSync(outDir, { recursive: true }); } catch {}
    const fname = `llm_${Date.now()}_${Math.random().toString(36).slice(2,8)}.json`;
    const file = path.join(outDir, fname);
    const meta = {
      prompt,
      model: model || process.env.OPENAI_MODEL || 'gpt-4o-mini',
      systemApplied: Boolean(systemPrompt && systemPrompt.length > 0)
    };
    const payload = { text: res.text, meta };
    try { fs.writeFileSync(file, JSON.stringify(payload, null, 2)); } catch {}
    const words = String(res.text || '').trim().split(/\s+/).filter(Boolean).length;
    return {
      data: { text: res.text, llmMessageId: res.id },
      artifacts: [{ type: 'json', path: path.relative(root, file), words, metadata: meta }],
      metrics: { costUsd: res.costUsd, tokensIn: res.tokensIn, tokensOut: res.tokensOut }
    };
  },

  // Composite handled by executor
  "composite": async () => ({})
};
