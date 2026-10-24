# Recount

Recount records work performed by people in shared workspaces. It is pre-release.

Install Bun, Vite+ (`vp`) and Docker, and start Docker. Local development needs no cloud accounts.

```sh
bun install --frozen-lockfile
cp .env.development.example .env.development
vp run dev    # PostgreSQL, migrations, API and web
vp check      # formatting, lint, TypeScript, Effect diagnostics
vp run ready  # docs links, checks, tests, builds
```

`vp run deploy:prod` deploys production; see [deployment](docs/guides/deployment.md).

- [Agent instructions](AGENTS.md): repository rules.
- [Task map](docs/README.md): where each kind of change lives.
- [Glossary](CONTEXT.md): domain vocabulary.
- [Architecture](docs/architecture.md): ownership and execution boundaries.
