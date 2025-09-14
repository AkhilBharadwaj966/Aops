# Hierarchical Agent Platform (Monorepo)

This repo contains a minimal hierarchical agent platform with:
- Next.js 14 operator console (TypeScript)
- Prisma + SQLite metadata/tracing
- In-process orchestrator with YAML workflows, tiny queue, retries
- Two example workflows with deterministic outputs (no external LLMs)

See Quickstart at the end to run locally with Node 20 and pnpm.

## Structure

See file tree in this output. Key apps/packages:
- `apps/web`: Next.js operator console, orchestrator, API routes, workflows
- `packages/db`: Prisma schema, seed script
- `packages/shared`: Shared types and QA checks

## Notes
- DB lives at `./data/app.db` via `DATABASE_URL` in `.env`.
- Orchestrator is in-process with a small concurrency queue and graceful shutdown.
- Retrieval is a stub with naive cosine similarity over arrays.

## Quickstart

1) Install pnpm if needed
2) Install deps, generate Prisma client, migrate, and seed
3) Start the web app and run the demo workflow

Commands are provided at the end of this output under "Quickstart".

