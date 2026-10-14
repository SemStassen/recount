# Recount

Recount records work performed by people in shared workspaces. It is pre-release.

Install Bun, Vite+ (`vp`), and Docker first; start Docker. Local development uses checked-in development presets and needs no cloud accounts.

```sh
bun install --frozen-lockfile
vp run dev:prepare # start local PostgreSQL and apply migrations
vp run dev    # backend and web
vp check      # formatting, lint, TypeScript, Effect diagnostics
vp run ready  # links, static checks, tests, builds
```

Deploy a committed checkout or create an on-demand PR preview:

```sh
vp run deploy
vp run preview 8
vp run preview:remove 8
```

These commands use your connected Alchemy profile. Deployment runs checks, shows the plan, asks before applying it, and verifies the result. See [deployment setup](docs/guides/deployment.md).

Read [development setup](docs/guides/development.md) for editor configuration and desktop prerequisites. Use Bun for packages and `vp` for development and verification.

- [Documentation](docs/README.md): find the owner, guide, and tests for a change.
- [Product glossary](CONTEXT.md): domain vocabulary.
- [Architecture](docs/architecture.md): ownership and execution boundaries.
- [Agent instructions](AGENTS.md): repository constraints.
