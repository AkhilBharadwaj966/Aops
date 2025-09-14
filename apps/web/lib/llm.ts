import { randomUUID } from "node:crypto";

type LLMInput = { system?: string; prompt: string; model?: string };
type LLMResult = { id: string; text: string; tokensIn: number; tokensOut: number; costUsd: number };

export async function callLLM(input: LLMInput): Promise<LLMResult> {
  const { OPENAI_API_KEY, OPENAI_MODEL } = process.env as Record<string, string | undefined>;
  const model = input.model || OPENAI_MODEL || "gpt-4o-mini";
  const system = input.system || "";
  const prompt = input.prompt;

  if (!OPENAI_API_KEY) {
    const text = `[stub:${model}] ${prompt.slice(0, 200)} ...`;
    return { id: randomUUID(), text, tokensIn: 256, tokensOut: 128, costUsd: 0 };
  }

  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: JSON.stringify({
      model,
      input: [{ role: "system", content: system }, { role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    const text = `[llm_error:${res.status}] ${err.slice(0, 200)}`;
    return { id: randomUUID(), text, tokensIn: 0, tokensOut: 0, costUsd: 0 };
  }
  const json = await res.json();
  const outText = json?.output?.[0]?.content?.[0]?.text ?? json?.output_text ?? JSON.stringify(json).slice(0, 400);
  return { id: json.id || randomUUID(), text: outText, tokensIn: 0, tokensOut: 0, costUsd: 0 };
}

