// Naive cosine similarity over arrays
export function cosine(a: number[], b: number[]): number {
  const minLen = Math.min(a.length, b.length);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < minLen; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

// Stub embedder: deterministic from string
export function embed(text: string, dim = 16): number[] {
  const out = new Array(dim).fill(0);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out[i % dim] += ((code % 31) - 15) / 100;
  }
  return out;
}

export type RetrievalItem = { id: string; text: string };

export function retrieve(query: string, corpus: RetrievalItem[], k = 3) {
  const q = embed(query);
  return corpus
    .map((c) => ({ ...c, score: cosine(q, embed(c.text)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

