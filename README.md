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

Deploy reviewed code to an explicit Alchemy stage:

```sh
vp run deploy --stage production
vp run deploy:verify --stage production
vp run deploy --stage pr-8
vp run preview:remove --stage pr-8
```

Copy [.env.example](.env.example) to `.env` for public deployment settings. These commands use your connected Alchemy profile. The deployment task runs checks and invokes Alchemy directly. Run health verification separately. See [deployment setup](docs/guides/deployment.md).

Read [development setup](docs/guides/development.md) for editor configuration and desktop prerequisites. Use Bun for packages and `vp` for development and verification.

- [Documentation](docs/README.md): find the owner, guide, and tests for a change.
- [Product glossary](CONTEXT.md): domain vocabulary.
- [Architecture](docs/architecture.md): ownership and execution boundaries.
- [Agent instructions](AGENTS.md): repository constraints.
