import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

// Ensure DATABASE_URL for runtime if not set (SQLite)
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = `file:${path.resolve(process.cwd(), 'data', 'app.db')}`;
}

const prisma = new PrismaClient();

async function upsertWorkflow(projectId, filePath) {
  const yamlText = fs.readFileSync(filePath, 'utf8');
  const wf = YAML.parse(yamlText);
  const existing = await prisma.workflow.findFirst({ where: { projectId, name: wf.name, version: wf.version } });
  if (!existing) {
    const created = await prisma.workflow.create({ data: { projectId, name: wf.name, version: wf.version, yaml: yamlText, status: 'active', description: wf.description ?? null } });
    // nodes
    const nodeNameToId = new Map();
    for (const n of wf.nodes) {
      const node = await prisma.workflowNode.create({ data: { workflowId: created.id, name: n.name, nodeType: n.type, configJson: JSON.stringify(n.config ?? {}) } });
      nodeNameToId.set(n.name, node.id);
    }
    // edges
    for (const e of wf.edges) {
      await prisma.workflowEdge.create({ data: { workflowId: created.id, fromNodeId: nodeNameToId.get(e.from), toNodeId: nodeNameToId.get(e.to), conditionJson: '{}' } });
    }
    return created;
  } else {
    await prisma.workflow.update({ where: { id: existing.id }, data: { yaml: yamlText } });
    return existing;
  }
}

async function main() {
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  const user = await prisma.user.upsert({ where: { email: 'operator@example.com' }, update: {}, create: { email: 'operator@example.com', name: 'Operator' } });
  const project = await prisma.project.upsert({ where: { ownerId_name: { ownerId: user.id, name: 'Demo Project' } }, update: {}, create: { ownerId: user.id, name: 'Demo Project', description: 'Demo workflows' } });

  const root = process.cwd();
  const wfDir = path.join(root, 'apps', 'web', 'workflows');
  await upsertWorkflow(project.id, path.join(wfDir, 'learning_book_to_anki.yaml'));
  await upsertWorkflow(project.id, path.join(wfDir, 'app_dev_mvp_week.yaml'));

  console.log('Seed complete');
}

/* after workflows are upserted */
// Create sample agents and hierarchy
try {
  const project = await prisma.project.findFirst();
  if (project) {
    const exec = await prisma.agent.upsert({
      where: { projectId_name: { projectId: project.id, name: "ExecutivePlanner" } },
      update: {},
      create: { projectId: project.id, name: "ExecutivePlanner", description: "L3 planning agent", capabilityKey: "composite", isComposite: true }
    });
    const sup = await prisma.agent.upsert({
      where: { projectId_name: { projectId: project.id, name: "ChapterSupervisor" } },
      update: {},
      create: { projectId: project.id, name: "ChapterSupervisor", description: "L2 supervisor for learning", capabilityKey: "qa.apply", tools: "", configJson: "{}" }
    });
    const worker = await prisma.agent.upsert({
      where: { projectId_name: { projectId: project.id, name: "CardWorker" } },
      update: {},
      create: { projectId: project.id, name: "CardWorker", description: "L1 card generator", capabilityKey: "gen.cards", tools: "retrieval", configJson: JSON.stringify({ target_cards_per_chapter: 10 }) }
    });
    await prisma.agentEdge.upsert({
      where: { id: exec.id },
      update: {},
      create: { parentId: exec.id, childId: sup.id, orderIndex: 0 }
    }).catch(async () => {
      await prisma.agentEdge.create({ data: { parentId: exec.id, childId: sup.id, orderIndex: 0 } });
    });
    await prisma.agentEdge.create({ data: { parentId: sup.id, childId: worker.id, orderIndex: 0 } }).catch(() => {});
  }
} catch {}

main().finally(async () => { await prisma.$disconnect(); });
