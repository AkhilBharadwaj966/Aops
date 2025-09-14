import { QAResult } from './types';

// Simple density: words per card; expect 60-120 words in answer
export function densityCheck(answers: string[]): { ok: boolean; reason: string } {
  const outOfRange = answers.filter((a) => {
    const n = a.trim().split(/\s+/).length;
    return n < 60 || n > 120;
  }).length;
  const ok = outOfRange === 0;
  return { ok, reason: ok ? 'density_ok' : `density_out_of_range:${outOfRange}` };
}

// Dedup across questions and answers
export function dedupCheck(qs: string[], as: string[]): { ok: boolean; reason: string } {
  const set = new Set<string>();
  let dups = 0;
  for (const x of [...qs, ...as]) {
    const k = x.toLowerCase().replace(/\s+/g, ' ').trim();
    if (set.has(k)) dups++;
    set.add(k);
  }
  const ok = dups === 0;
  return { ok, reason: ok ? 'dedup_ok' : `duplicates:${dups}` };
}

// Citation presence: require at least one citation span per artifact
export function citationPresenceCheck(citations: Array<any>[]): { ok: boolean; reason: string } {
  const missing = citations.filter((c) => !c || c.length === 0).length;
  const ok = missing === 0;
  return { ok, reason: ok ? 'citations_present' : `missing_citations:${missing}` };
}

export function runQA(
  cards: Array<{ q: string; a: string; citations: Array<any> }>,
  minAcceptance = 0.9
): QAResult {
  const qs = cards.map((c) => c.q);
  const as = cards.map((c) => c.a);
  const cs = cards.map((c) => c.citations);
  const d = densityCheck(as);
  const du = dedupCheck(qs, as);
  const ci = citationPresenceCheck(cs);
  const checks = [d, du, ci];
  const passCount = checks.filter((c) => c.ok).length;
  const acceptance = passCount / checks.length;
  return { ok: acceptance >= minAcceptance, acceptanceScore: acceptance, reasons: checks.map((c) => c.reason) };
}

