import prisma from "./prisma";

export type ChunkDoc = { id: string; sourceId: string; start: number; end: number; text: string; sectionTitle?: string | null; chapterIndex?: number | null };
export type RetrievalResult = { chunkId: string; sourceId: string; score: number; spanStart: number; spanEnd: number };

export interface RetrievalRepository {
  index(projectId: string, sourceId: string, chunks: ChunkDoc[]): Promise<void>;
  search(projectId: string, query: string, k: number, filters?: Record<string, any>): Promise<RetrievalResult[]>;
}

function bow(s: string) {
  const m: Record<string, number> = {};
  for (const w of s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)) {
    if (!w) continue; m[w] = (m[w] || 0) + 1;
  }
  return m;
}
function cosine(a: Record<string, number>, b: Record<string, number>) {
  let dot = 0, aa = 0, bb = 0;
  for (const k in a) { dot += (a[k] || 0) * (b[k] || 0); aa += (a[k]||0)*(a[k]||0); }
  for (const k in b) { bb += (b[k]||0)*(b[k]||0); }
  return aa && bb ? dot / (Math.sqrt(aa) * Math.sqrt(bb)) : 0;
}

export class TfidfLocal implements RetrievalRepository {
  async index(projectId: string, sourceId: string, chunks: ChunkDoc[]) {
    for (const c of chunks) {
      await prisma.sourceChunk.create({ data: { id: c.id, sourceId, start: c.start, end: c.end, sectionTitle: c.sectionTitle || null, chapterIndex: c.chapterIndex || null, text: c.text } }).catch(async () => {
        await prisma.sourceChunk.update({ where: { id: c.id }, data: { text: c.text, start: c.start, end: c.end, sectionTitle: c.sectionTitle || null, chapterIndex: c.chapterIndex || null } });
      });
    }
  }
  async search(projectId: string, query: string, k: number, filters?: Record<string, any>) {
    const chunks = await prisma.sourceChunk.findMany({ where: {}, take: 500 });
    const q = bow(query);
    const scored = chunks.map((c) => ({ chunkId: c.id, sourceId: c.sourceId, score: cosine(q, bow(c.text)), spanStart: c.start, spanEnd: c.end }));
    return scored.sort((a,b)=>b.score-a.score).slice(0, k);
  }
}

export class SqliteVss implements RetrievalRepository {
  async index(projectId: string, sourceId: string, chunks: ChunkDoc[]) { /* placeholder */ await new TfidfLocal().index(projectId, sourceId, chunks); }
  async search(projectId: string, query: string, k: number, filters?: Record<string, any>) { return new TfidfLocal().search(projectId, query, k, filters); }
}

export function getRetrievalRepo(): RetrievalRepository {
  if (process.env.RETRIEVAL_BACKEND === 'sqlite_vss') return new SqliteVss();
  return new TfidfLocal();
}

