# Recount

Recount records the work that people do in shared workspaces. It is not released yet.

Local development needs no cloud accounts. To start:

1. Install Bun, Vite+ (`vp`) and Docker.
2. Start Docker.
3. Run these commands:

```sh
bun install --frozen-lockfile
cp .env.development.example .env.development
vp run dev    # PostgreSQL, migrations, API and web
vp check      # formatting, lint, TypeScript, Effect diagnostics
vp run ready  # docs links, checks, tests, builds
```

`vp run deploy:prod` deploys production. Refer to [deployment](docs/guides/deployment.md).

- [Agent instructions](AGENTS.md): repository rules, and where each guide lives. Each package has its own `AGENTS.md`.
- [Glossary](CONTEXT.md): domain vocabulary.
- [Architecture](docs/architecture.md): ownership and execution boundaries.
