import prisma from './prisma';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import YAML from 'yaml';
import { runQA } from '@repo/shared/checks';
import fs from "node:fs/promises";
import pdf from "pdf-parse";
import { getRetrievalRepo } from './retrievalRepo';

export type RunContext = { runId: string; projectId: string; workflowId: string };
export type NodeInput = Record<string, any>;
export type NodeConfig = Record<string, any>;
export type NodeOutput = { data?: any; artifacts?: any[]; metrics?: any };

type NodeHandler = (ctx: RunContext, input: NodeInput, config: NodeConfig) => Promise<NodeOutput>;

type WorkflowGraph = {
  name: string; version: number;
  nodes: { name: string; type: string; config?: any }[];
  edges: { from: string; to: string }[];
};

class TinyQueue {
  private concurrency: number;
  private running = 0;
  private queue: Array<() => Promise<void>> = [];
  private accepting = true;
  private runningTasks = new Set<Promise<void>>();

  constructor(concurrency = 4) {
    this.concurrency = concurrency;
    process.on('SIGINT', async () => {
      this.accepting = false;
      const tasks = Array.from(this.runningTasks);
      const timeout = new Promise<void>((resolve) => setTimeout(resolve, 3000));
      await Promise.race([Promise.allSettled(tasks).then(() => undefined), timeout]);
      // Mark any still-running steps as failed
      // We don't know which step IDs here; per-step handlers will catch cancellation.
      process.exit(0);
    });
  }

  push(task: () => Promise<void>) {
    if (!this.accepting) return;
    this.queue.push(task);
    this.drain();
  }

  private drain() {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const t = this.queue.shift()!;
      this.running++;
      const p = t().catch(() => {}).finally(() => {
        this.running--;
        this.runningTasks.delete(p);
        this.drain();
      });
      this.runningTasks.add(p);
    }
  }
}

export const nodeRegistry: Record<string, NodeHandler> = {
    'ingest.pdf': async (ctx, input) => {
      const supplied = input?.payload?.pdfPath as string | undefined;
      const root = path.resolve(process.cwd(), '..', '..');
      const tryPaths: string[] = [];
      if (supplied) {
        if (path.isAbsolute(supplied)) tryPaths.push(supplied);
        else tryPaths.push(supplied, path.join(root, supplied));
      }
      // Default demo file
      tryPaths.push('apps/web/public/demo.pdf', path.join(root, 'apps/web/public/demo.pdf'));

      let fileBuf: Buffer | null = null;
      for (const p of tryPaths) {
        try {
          if (fsSync.existsSync(p)) {
            fileBuf = await fs.readFile(p);
            break;
          }
        } catch {}
      }

      if (!fileBuf) {
        // Fallback: produce stub chunks without reading a file
        const chunks = Array.from({ length: 3 }).map((_, i) => ({ id: `ch_${i + 1}`, title: `Chapter ${i + 1}`, start: i * 100, end: i * 100 + 50, text: `Demo content ${i + 1}` }));
        // Index into retrieval repo with a dummy source
        const source = await prisma.source.create({ data: { projectId: ctx.projectId, uri: `demo://pdf/${ctx.runId}`, title: 'Demo PDF', mime: 'application/pdf', text: chunks.map(c=>c.text).join('\n') } });
        const repo = getRetrievalRepo();
        await repo.index(ctx.projectId, source.id, chunks.map(c=>({ id: c.id, sourceId: source.id, start: c.start, end: c.end, text: c.text, sectionTitle: c.title, chapterIndex: Number(c.id.split('_')[1])||0 })));
        return { data: { chunks } };
      }

      const parsed: any = await pdf(fileBuf as any);
      const raw: string = parsed.text || '';
      const parts = raw
        .split(/\n(?=Chapter\s+\d+|CHAPTER\s+\d+|Section\s+\d+|SECTION\s+\d+)/g)
        .map((s: string) => s.trim())
        .filter(Boolean);
      const chunks = parts.map((text: string, i: number) => {
        const start = raw.indexOf(text);
        return { id: `ch_${i + 1}`, title: `Chapter ${i + 1}`, start, end: start + text.length, text };
      });
      // Persist Source and Chunks
      const source = await prisma.source.create({ data: { projectId: ctx.projectId, uri: `file://${supplied || 'demo.pdf'}`, title: path.basename(supplied || 'demo.pdf'), mime: 'application/pdf', text: raw.substring(0, 5000) } });
      const repo = getRetrievalRepo();
      await repo.index(ctx.projectId, source.id, chunks.map(c=>({ id: c.id, sourceId: source.id, start: c.start, end: c.end, text: c.text, sectionTitle: c.title, chapterIndex: Number(c.id.split('_')[1])||0 })));
      return { data: { chunks } };
    },
    'plan.coverage': async () => {
      const plan = { target_cards_per_chapter: 10, notes: 'Demo coverage plan' };
      return { data: { plan } };
    },
    'gen.cards': async (ctx, input) => {
      const n = 6 + ((ctx.runId.charCodeAt(0) + (input?.retryCount || 0)) % 5);
      const repo = getRetrievalRepo();
      const cards = [] as any[];
      for (let i=0;i<n;i++){
        const q = `What is concept ${i+1}?`;
        const hits = await repo.search(ctx.projectId, q, 1);
        const a = Array.from({ length: 80 + (i % 30) }).map(()=> 'word').join(' ');
        const citations = hits.length ? [{ sourceId: hits[0].sourceId, spanStart: hits[0].spanStart, spanEnd: hits[0].spanEnd }] : [];
        cards.push({ q, a, citations });
      }
      return { data: { cards } };
    },
    'qa.apply': async (ctx, input, config) => {
      const cards = input?.cards || [];
      const qa = runQA(cards);
      return { data: { qa } };
    },
    'gate.sample': async (ctx, input) => {
      // Auto-approve 10% sample; in demo we approve all to simplify
      const artifacts = (input?.artifacts ?? []).map((a: any) => ({ ...a, approved: true }));
      return { data: { artifacts } };
    },
    'export.anki_tsv': async (ctx, input) => {
      const cards = input?.cards || [];
      const root = path.resolve(process.cwd(), '..', '..');
      const outDir = path.join(root, '.data', 'exports');
      fsSync.mkdirSync(outDir, { recursive: true });
      const file = path.join(outDir, `anki_${ctx.runId}.tsv`);
      const content = cards.map((c: any) => `${c.q}|${c.a}`).join('\n');
      fsSync.writeFileSync(file, content);
      return { artifacts: [{ type: 'anki_card_set', path: path.relative(root, file), bytes: content.length }] };
    },
    'export.srs': async (ctx, input) => {
      // Create SRS cards for approved anki_card_set artifacts in this run
      const arts = await prisma.artifact.findMany({ where: { runId: ctx.runId, type: 'anki_card_set', status: 'approved' } });
      const now = new Date();
      for (const a of arts) {
        await prisma.srs_cards.create({ data: { artifactId: a.id, projectId: ctx.projectId, dueAt: now } }).catch(()=>{});
      }
      return { data: { created: arts.length } };
    },
    // --- App dev workflow stubs ---
    // App-Dev workflow deterministic nodes
    'plan.idea_brief': async (_ctx, input) => {
      const idea = input?.payload?.idea ?? 'Demo idea';
      return {
        data: { brief: { idea, audience: 'engineers', scope_days: 7 } },
        artifacts: [
          { type: 'spec_doc', path: `local://idea_brief_${Date.now()}.json`, metadata: { idea }, words: 80 },
        ],
      };
    },
    'ingest.web': async () => ({ data: { links: ['https://example.com/a', 'https://example.com/b'] } }),
    'gen.spec': async (_ctx, input) => {
      const brief = input?.data?.brief ?? {};
      return {
        data: { spec: { ...brief, apis: ['GET /health', 'POST /jobs'] } },
        artifacts: [ { type: 'spec_doc', path: `local://spec_${Date.now()}.md`, metadata: { sections: 6 }, words: 400 } ],
      };
    },
    'gen.scaffold': async () => ({ data: { repo: 'demo-repo', folders: ['apps/web', 'packages/db'] } }),
    'gen.pr': async () => ({ data: { prs: [{ title: 'Init project' }, { title: 'Add workflow engine' }] }, artifacts: [{ type: 'pr_batch', path: `local://prs_${Date.now()}.json`, words: 120 }] }),
    'gen.tests': async () => ({ data: { tests: 12 } }),
    'ops.deploy': async () => ({ data: { url: 'https://demo.local' } }),
    'gen.release_notes': async () => ({ artifacts: [{ type: 'release_notes', path: `local://rn_${Date.now()}.md`, words: 180 }] }),
    'gen.landing_copy': async () => ({ artifacts: [{ type: 'landing_copy', path: `local://lp_${Date.now()}.md`, words: 140 }] }),
    'gen.outreach_emails': async () => ({ artifacts: [{ type: 'json', path: `local://outreach_${Date.now()}.json`, words: 100 }] }),
  };

class Orchestrator {
  private queue = new TinyQueue(4);
  private shuttingDown = false;
  private runningSteps = new Set<string>();

  constructor() {
    process.on('SIGINT', async () => {
      this.shuttingDown = true;
      // give steps a small grace period
      await new Promise((r) => setTimeout(r, 1500));
      for (const stepId of Array.from(this.runningSteps)) {
        try { await prisma.step.update({ where: { id: stepId }, data: { status: 'failed', errorMessage: 'Interrupted (SIGINT)' } }); } catch {}
      }
    });
  }

  async startRun(runId: string) {
    this.queue.push(async () => {
      const run = await prisma.run.findUnique({ where: { id: runId }, include: { workflow: true } });
      if (!run) return;
      const wfYaml = run.workflow.yaml;
      const wf = YAML.parse(wfYaml) as WorkflowGraph;
      const nodeByName = new Map(wf.nodes.map((n) => [n.name, n] as const));

      // Load DB nodes mapping
      const dbNodes = await prisma.workflowNode.findMany({ where: { workflowId: run.workflowId } });
      const dbNodeByName = new Map(dbNodes.map((n) => [n.name, n] as const));

      // Execution bookkeeping
      type ExecNode = { name: string; type: string; deps: string[]; outs: string[] };
      const deps = new Map<string, Set<string>>();
      const outs = new Map<string, Set<string>>();
      for (const e of wf.edges) {
        if (!deps.has(e.to)) deps.set(e.to, new Set());
        deps.get(e.to)!.add(e.from);
        if (!outs.has(e.from)) outs.set(e.from, new Set());
        outs.get(e.from)!.add(e.to);
      }
      const allNames = new Set(wf.nodes.map((n) => n.name));
      for (const n of allNames) { if (!deps.has(n)) deps.set(n, new Set()); if (!outs.has(n)) outs.set(n, new Set()); }

      const context: RunContext = { runId: run.id, projectId: run.projectId, workflowId: run.workflowId };
      const dataStore: Record<string, any> = {};
      const completed = new Set<string>();
      const failed = new Set<string>();

      // Mark run started
      await prisma.run.update({ where: { id: run.id }, data: { status: 'running', startedAt: new Date() } });

      const ready = Array.from(allNames).filter((n) => deps.get(n)!.size === 0);
      const inProgress = new Set<string>();

      const scheduleNode = async (name: string, attempt = 1) => {
        const def = nodeByName.get(name)!;
        const dbNode = dbNodeByName.get(name)!;
        // Respect cancellation: don't schedule if run was cancelled
        const latestRun = await prisma.run.findUnique({ where: { id: run.id } });
        if (!latestRun || latestRun.status === 'cancelled' || latestRun.haltedReason === 'cancelled_by_operator') {
          return;
        }
        // Build canonical input and idempotency key
        const input = { ...dataStore, retryCount: attempt - 1 };
        const canon: any = JSON.parse(JSON.stringify(input));
        delete (canon as any).retryCount;
        const idemKey = crypto.createHash('sha1').update(JSON.stringify({ runId: run.id, nodeId: dbNode.id, input: canon })).digest('hex');

        const priorSucceeded = await prisma.step.findFirst({ where: { runId: run.id, idempotencyKey: idemKey, status: 'succeeded' } });
        if (priorSucceeded) {
          await prisma.step.create({ data: { runId: run.id, nodeId: dbNode.id, status: 'skipped', attempt, idempotencyKey: idemKey, inputSnapshot: JSON.stringify(canon), errorMessage: 'idempotent_succeeded' } });
          console.log(`[runner] skip idempotent_succeeded run=${run.id} node=${name}`);
          return;
        }
        const priorRunning = await prisma.step.findFirst({ where: { runId: run.id, idempotencyKey: idemKey, status: 'running' } });
        if (priorRunning) {
          await prisma.step.create({ data: { runId: run.id, nodeId: dbNode.id, status: 'skipped', attempt, idempotencyKey: idemKey, inputSnapshot: JSON.stringify(canon), errorMessage: `idempotent_running:${priorRunning.id}` } });
          console.log(`[runner] skip idempotent_running run=${run.id} node=${name} runningStep=${priorRunning.id}`);
          return;
        }

        let step = await prisma.step.create({ data: { runId: run.id, nodeId: dbNode.id, status: 'queued', attempt, idempotencyKey: idemKey, inputSnapshot: JSON.stringify(canon) } });
        const startedAt = new Date();
        step = await prisma.step.update({ where: { id: step.id }, data: { status: 'running', startedAt, lockedAt: new Date(), lockOwner: String(process.pid) } });
        this.runningSteps.add(step.id);
        const handler = nodeRegistry[def.type];
        let tokenIn = 100 + attempt * 5; // fake
        let tokenOut = 200 + attempt * 7; // fake
        const t0 = Date.now();
        try {
          if (this.shuttingDown) throw new Error('Shutdown in progress');
          const result = await handler(context, input, def.config || {});
          const latency = Date.now() - t0;

          // persist artifacts
          if (result.artifacts && result.artifacts.length > 0) {
            for (const a of result.artifacts) {
              const art = await prisma.artifact.create({
                data: {
                  runId: run.id,
                  nodeId: dbNode.id,
                  type: mapArtifactType(a.type),
                  path: a.path || '',
                  bytes: a.bytes ? BigInt(a.bytes) : undefined,
                  words: a.words,
                  metadata: JSON.stringify(a.metadata || {}),
                }
              });
              // Auto-approval demo for gate.sample
              if (def.type === 'gate.sample') {
                const user = await prisma.user.findFirst();
                if (user) {
                  await prisma.approval.create({ data: { artifactId: art.id, reviewerId: user.id, decision: 'approved' } });
                  await prisma.artifact.update({ where: { id: art.id }, data: { status: 'approved' } });
                }
              }
            }
          }

          // checkpoint data
          if (result.data) dataStore[name] = result.data;

          await prisma.step.update({
            where: { id: step.id },
            data: { status: 'succeeded', finishedAt: new Date(), tokenInput: BigInt(tokenIn), tokenOutput: BigInt(tokenOut), costUsd: new prisma.Prisma.Decimal(0), latencyMs: latency }
          });

          // Budget enforcement
          const budget = await prisma.budget.findFirst({ where: { projectId: run.projectId, OR: [{ workflowId: run.workflowId }, { workflowId: null }] } });
          if (budget) {
            const stepsSoFar = await prisma.step.findMany({ where: { runId: run.id } });
            const accIn = stepsSoFar.reduce((a, s) => a + Number(s.tokenInput || 0), 0);
            const accOut = stepsSoFar.reduce((a, s) => a + Number(s.tokenOutput || 0), 0);
            const cap = Number(budget.weeklyTokenCap || 0);
            if (budget.haltOnBreach && cap > 0 && (accIn + accOut) > cap) {
              await prisma.run.update({ where: { id: run.id }, data: { haltedReason: 'token_cap_exceeded' } });
              failed.add(name);
              inProgress.clear();
              return;
            }
          }

          // QA special-case: if failed acceptance, retry gen.cards once or halt per policy
          if (def.type === 'qa.apply') {
            const qa = result.data.qa;
            // Attach acceptance score to artifacts from previous gen.cards if any
            const cards = (dataStore['gen.cards']?.cards || dataStore['gen.cards_retry']?.cards) ?? [];
            if (qa && cards.length) {
              const nodeCards = await prisma.workflowNode.findFirst({ where: { workflowId: run.workflowId, nodeType: 'gen.cards' } });
              if (nodeCards) {
                await prisma.artifact.create({
                  data: { runId: run.id, nodeId: nodeCards.id, type: 'json', path: '', metadata: JSON.stringify({ qa }) }
                });
              }
            }
            if (!qa?.pass && (dataStore['gen.cards_retry_count'] || 0) < 1) {
              dataStore['gen.cards_retry_count'] = (dataStore['gen.cards_retry_count'] || 0) + 1;
              // schedule gen.cards again synchronously
              await scheduleNode('gen.cards', 2);
              dataStore['gen.cards_retry'] = dataStore['gen.cards'];
            } else if (!qa?.pass && budget?.haltOnBreach) {
              await prisma.run.update({ where: { id: run.id }, data: { haltedReason: 'qa_acceptance_breach' } });
              failed.add(name);
              inProgress.clear();
              return;
            }
          }

          completed.add(name);
          inProgress.delete(name);
          // if all downstream deps satisfied, schedule them
          for (const next of outs.get(name) || []) {
            const allDone = Array.from(deps.get(next) || []).every((d) => completed.has(d));
            if (allDone && !inProgress.has(next) && !completed.has(next) && !failed.has(next)) {
              inProgress.add(next);
              // fire and forget to allow concurrency
              scheduleNode(next).then(() => {}).catch(() => {});
            }
          }
        } catch (err: any) {
          const msg = String(err?.message || err);
          await prisma.step.update({ where: { id: step.id }, data: { status: 'failed', finishedAt: new Date(), errorMessage: msg, firstError: (step as any).firstError || msg } });
          failed.add(name);
          inProgress.delete(name);
        }
        finally {
          this.runningSteps.delete(step.id);
        }
      };

      // kick off
      for (const n of ready) { inProgress.add(n); scheduleNode(n).then(() => {}).catch(() => {}); }

      // Wait until finished
      const allNamesArr = Array.from(allNames);
      const poll = async () => {
        while (true) {
          if (allNamesArr.every((n) => completed.has(n) || failed.has(n))) break;
          await new Promise((r) => setTimeout(r, 100));
        }
      };
      await poll();

      const anyFailed = failed.size > 0;
      // aggregate tokens
      const steps = await prisma.step.findMany({ where: { runId: run.id } });
      const totIn = steps.reduce((a, s) => a + Number(s.tokenInput || 0n), 0);
      const totOut = steps.reduce((a, s) => a + Number(s.tokenOutput || 0n), 0);
      await prisma.run.update({ where: { id: run.id }, data: { status: anyFailed ? 'failed' : 'succeeded', finishedAt: new Date(), tokenInput: BigInt(totIn), tokenOutput: BigInt(totOut) } });
    });
  }
}

function mapArtifactType(t: string): any {
  // Prisma enum mapping string; trust input keys from registry
  return t as any;
}

export const orchestrator = new Orchestrator();
