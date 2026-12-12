# apps/web

Next.js frontend for ktblog.dev. Commands and conventions live in the root [`AGENTS.md`](../../AGENTS.md); architecture decisions are in [`docs/adr/`](../../docs/adr/).

Running `pnpm dev` or `pnpm start` outside docker compose needs `API_INTERNAL_URL` (for example `API_INTERNAL_URL=http://localhost:8081 pnpm dev`); the server exits at startup without it. See Environment variables in the root `AGENTS.md`.
