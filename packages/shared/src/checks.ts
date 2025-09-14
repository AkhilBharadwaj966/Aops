export function wordCount(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export function cosine(a: Record<string, number>, b: Record<string, number>) {
  let dot = 0, aa = 0, bb = 0;
  for (const k in a) { dot += (a[k] || 0) * (b[k] || 0); aa += (a[k] || 0) * (a[k] || 0); }
  for (const k in b) { bb += (b[k] || 0) * (b[k] || 0); }
  return aa && bb ? dot / (Math.sqrt(aa) * Math.sqrt(bb)) : 0;
}

export function bow(s: string) {
  const m: Record<string, number> = {};
  for (const w of s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)) {
    if (!w) continue;
    m[w] = (m[w] || 0) + 1;
  }
  return m;
}

export function densityCheck(cards: { a: string }[], min = 60, max = 120) {
  const failures: number[] = [];
  cards.forEach((c, i) => {
    const n = wordCount(c.a || "");
    if (n < min || n > max) failures.push(i);
  });
  return { pass: failures.length === 0, reason: failures.length ? `density_violation:${failures.join(",")}` : null };
}

export function dedupCheck(cards: { q: string; a: string }[], thresh = 0.85) {
  const qvecs = cards.map(c => bow(c.q || ""));
  const avecs = cards.map(c => bow(c.a || ""));
  const dups: string[] = [];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const qsim = cosine(qvecs[i], qvecs[j]);
      const asim = cosine(avecs[i], avecs[j]);
      if (qsim >= thresh || asim >= thresh) dups.push(`${i}-${j}`);
    }
  }
  return { pass: dups.length === 0, reason: dups.length ? `duplicate_pairs:${dups.join("|")}` : null };
}

export function citationPresenceCheck(cards: { citations?: any[] }[]) {
  const misses: number[] = [];
  cards.forEach((c, i) => { if (!c.citations || c.citations.length === 0) misses.push(i); });
  return { pass: misses.length === 0, reason: misses.length ? `missing_citations:${misses.join(",")}` : null };
}

export function runQA(cards: any[]) {
  const r1 = densityCheck(cards);
  const r2 = dedupCheck(cards);
  const r3 = citationPresenceCheck(cards);
  const results = [r1, r2, r3];
  const pass = results.every(r => r.pass);
  return { pass, acceptanceScore: pass ? 0.96 : 0.6, reasons: results.filter(r => !r.pass).map(r => r.reason) };
}
