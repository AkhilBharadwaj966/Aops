import { PrismaClient, ArtifactType, ArtifactStatus, Prisma } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

// Ensure DATABASE_URL resolves to repo_root/data/app.db for SQLite when running from this package
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:./') || process.env.DATABASE_URL.startsWith('file:data')) {
  const root = path.resolve(process.cwd(), '..', '..');
  const dbPath = path.join(root, 'data', 'app.db');
  process.env.DATABASE_URL = `file:${dbPath}`;
}

const prisma = new PrismaClient();

type WorkflowDef = {
  name: string;
  version: number;
  description?: string;
  nodes: { name: string; type: string; config?: any }[];
  edges: { from: string; to: string }[];
};

async function upsertWorkflow(projectId: string, filePath: string) {
  const yamlText = fs.readFileSync(filePath, 'utf8');
  const wf = YAML.parse(yamlText) as WorkflowDef;

  const existing = await prisma.workflow.findFirst({
    where: { projectId, name: wf.name, version: wf.version },
    include: { nodes: true, edges: true }
  });

  if (!existing) {
    const created = await prisma.workflow.create({
      data: {
        projectId,
        name: wf.name,
        version: wf.version,
        yaml: yamlText,
        status: 'active',
        description: wf.description ?? null
      }
    });
    // Create nodes
    const nodeNameToId = new Map<string, string>();
    for (const n of wf.nodes) {
      const node = await prisma.workflowNode.create({
        data: {
          workflowId: created.id,
          name: n.name,
          nodeType: n.type,
          configJson: JSON.stringify(n.config ? n.config : {})
        }
      });
      nodeNameToId.set(n.name, node.id);
    }
    // Create edges
    for (const e of wf.edges) {
      await prisma.workflowEdge.create({
        data: {
          workflowId: created.id,
          fromNodeId: nodeNameToId.get(e.from)!,
          toNodeId: nodeNameToId.get(e.to)!,
          conditionJson: "{}"
        }
      });
    }
    return created;
  } else {
    // Update YAML if changed, keep nodes/edges as-is (simple v0)
    await prisma.workflow.update({
      where: { id: existing.id },
      data: { yaml: yamlText }
    });
    return existing;
  }
}

async function main() {
  const dataDir = path.resolve(process.cwd(), '..', '..', 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  const user = await prisma.user.upsert({
    where: { email: 'operator@example.com' },
    update: {},
    create: { email: 'operator@example.com', name: 'Operator' }
  });

  const project = await prisma.project.upsert({
    where: { ownerId_name: { ownerId: user.id, name: 'Demo Project' } },
    update: {},
    create: { ownerId: user.id, name: 'Demo Project', description: 'Demo workflows' }
  });

  // Tiny source for citations
  const source = await prisma.source.upsert({
    where: { projectId_uri: { projectId: project.id, uri: 'demo://book/ch1' } },
    update: {},
    create: {
      projectId: project.id,
      uri: 'demo://book/ch1',
      title: 'Demo Book Chapter 1',
      mime: 'text/plain',
      text: 'This is a small demo source text used for fake citations in QA.'
    }
  });

  // Budgets defaults
  // Create a default budget if none exists
  const existingBudget = await prisma.budget.findFirst({ where: { projectId: project.id } });
  if (!existingBudget) {
    await prisma.budget.create({
      data: {
        projectId: project.id,
        weeklyTokenCap: BigInt(100000),
        weeklyWebCap: 50,
        minAcceptance: new Prisma.Decimal(0.9),
        maxDuplicates: new Prisma.Decimal(0.05),
        haltOnBreach: true,
        windowSizeN: 50
      }
    });
  }

  // Workflows from apps/web/workflows
  const root = path.resolve(process.cwd(), '..', '..');
  const wfDir = path.join(root, 'apps', 'web', 'workflows');
  const learning = path.join(wfDir, 'learning_book_to_anki.yaml');
  const appdev = path.join(wfDir, 'app_dev_mvp_week.yaml');

  const wf1 = await upsertWorkflow(project.id, learning);
  const wf2 = await upsertWorkflow(project.id, appdev);

  // Seed a placeholder artifact to visualize UI quickly (optional, behind no-op)
  if (false && wf1 && source) {
    await prisma.artifact.create({
      data: {
        runId: 'seed-run',
        nodeId: (await prisma.workflowNode.findFirst({ where: { workflowId: wf1.id, nodeType: 'gen.cards' } }))!.id,
        type: ArtifactType.anki_card_set,
        path: 'exports/seed.tsv',
        status: ArtifactStatus.draft,
        storage: 'local'
      }
    }).catch(() => {});
  }

  console.log('Seed complete');
  console.log({ userId: user.id, projectId: project.id, workflows: [wf1.name, wf2.name] });
}

main().finally(async () => {
  await prisma.$disconnect();
});
