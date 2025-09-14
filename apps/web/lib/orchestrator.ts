import prisma from './prisma';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { runQA } from '@repo/shared/checks';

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

class Orchestrator {
  private queue = new TinyQueue(4);
  private shuttingDown = false;
  private runningSteps = new Set<string>();

  private registry: Record<string, NodeHandler> = {
    'ingest.pdf': async (ctx, input) => {
      const pdfPath = input?.payload?.pdfPath || 'apps/web/public/demo.pdf';
      const chunks = Array.from({ length: 5 }).map((_, i) => ({
        id: `chunk-${i + 1}`,
        text: `Demo chunk ${i + 1} from ${pdfPath}`
      }));
      return { data: { chunks } };
    },
    'plan.coverage': async () => {
      const plan = { target_cards_per_chapter: 10, notes: 'Demo coverage plan' };
      return { data: { plan } };
    },
    'gen.cards': async (ctx, input) => {
      const n = 6 + ((ctx.runId.charCodeAt(0) + (input?.retryCount || 0)) % 5);
      const cards = Array.from({ length: n }).map((_, i) => ({
        q: `What is concept ${i + 1}?`,
        a: Array.from({ length: 80 + (i % 30) })
          .map(() => 'word')
          .join(' '),
        citations: [{ sourceUri: 'demo://book/ch1', spanStart: i * 10, spanEnd: i * 10 + 5 }]
      }));
      return { data: { cards } };
    },
    'qa.apply': async (ctx, input, config) => {
      const minAcceptance = Number(config?.minAcceptance ?? 0.9);
      const cards = input?.cards || [];
      const qa = runQA(cards, minAcceptance);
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
      fs.mkdirSync(outDir, { recursive: true });
      const file = path.join(outDir, `anki_${ctx.runId}.tsv`);
      const content = cards.map((c: any) => `${c.q}|${c.a}`).join('\n');
      fs.writeFileSync(file, content);
      return { artifacts: [{ type: 'anki_card_set', path: path.relative(root, file), bytes: content.length }] };
    },
    // --- App dev workflow stubs ---
    'plan.idea_brief': async () => ({ data: { brief: 'A simple todo app MVP in one week.' } }),
    'ingest.web': async () => ({ data: { links: ['https://example.com'] } }),
    'gen.spec': async () => ({ artifacts: [{ type: 'spec_doc', metadata: { sections: 5 } }] }),
    'gen.scaffold': async () => ({ data: { repo: 'scaffolded' } }),
    'gen.pr': async () => ({ artifacts: [{ type: 'pr_batch', metadata: { count: 3 } }] }),
    'gen.tests': async () => ({ data: { tests: 12 } }),
    'ops.deploy': async () => ({ data: { url: 'https://localhost' } }),
    'gen.release_notes': async () => ({ artifacts: [{ type: 'release_notes' }] }),
    'gen.landing_copy': async () => ({ artifacts: [{ type: 'landing_copy' }] }),
    'gen.outreach_emails': async () => ({ artifacts: [{ type: 'other', metadata: { emails: 5 } }] }),
  };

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
        let step = await prisma.step.create({ data: { runId: run.id, nodeId: dbNode.id, status: 'queued', attempt } });
        const startedAt = new Date();
        step = await prisma.step.update({ where: { id: step.id }, data: { status: 'running', startedAt } });
        this.runningSteps.add(step.id);
        const handler = this.registry[def.type];
        let tokenIn = 100 + attempt * 5; // fake
        let tokenOut = 200 + attempt * 7; // fake
        const t0 = Date.now();
        try {
          if (this.shuttingDown) throw new Error('Shutdown in progress');
          const input = { ...dataStore, retryCount: attempt - 1 };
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

          // QA special-case: if failed acceptance, retry gen.cards once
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
            if (!qa.ok && (dataStore['gen.cards_retry_count'] || 0) < 1) {
              dataStore['gen.cards_retry_count'] = (dataStore['gen.cards_retry_count'] || 0) + 1;
              // schedule gen.cards again synchronously
              await scheduleNode('gen.cards', 2);
              dataStore['gen.cards_retry'] = dataStore['gen.cards'];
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
          await prisma.step.update({ where: { id: step.id }, data: { status: 'failed', finishedAt: new Date(), errorMessage: String(err?.message || err) } });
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
