# Recount

Recount records work performed by people in shared workspaces. It is pre-release.

Install Bun, Vite+ (`vp`), and Docker first; start Docker. Local development uses `.env.development` and needs no cloud accounts.

```sh
bun install --frozen-lockfile
cp .env.development.example .env.development
vp run dev    # PostgreSQL, migrations, backend, and web
vp check      # formatting, lint, TypeScript, Effect diagnostics
vp run ready  # links, static checks, tests, builds
```

Deploy reviewed code to production:

```sh
vp run deploy:prod
```

Production domains are fixed in code; optional analytics settings are shown in [.env.production.example](.env.production.example). Deployment uses your connected Alchemy profile and production keys in Secrets Store. The deployment task runs checks and invokes Alchemy directly. See [deployment setup](docs/guides/deployment.md).

Read [development setup](docs/guides/development.md) for editor configuration and desktop prerequisites. Use Bun for packages and `vp` for development and verification.

- [Documentation](docs/README.md): find the owner, guide, and tests for a change.
- [Product glossary](CONTEXT.md): domain vocabulary.
- [Architecture](docs/architecture.md): ownership and execution boundaries.
- [Agent instructions](AGENTS.md): repository constraints.
