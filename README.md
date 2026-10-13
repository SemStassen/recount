# Recount

Recount records work performed by people in shared workspaces. It is pre-release.

```sh
bun install
vp run dev:prepare # start local PostgreSQL and apply migrations
vp run dev    # backend and web
vp check      # formatting, lint, TypeScript, Effect diagnostics
vp run ready  # links, static checks, tests, builds
```

Read [development setup](docs/guides/development.md) for editor configuration and desktop prerequisites. Use Bun for packages and `vp` for development and verification.

- [Documentation](docs/README.md): find the owner, guide, and tests for a change.
- [Product glossary](CONTEXT.md): domain vocabulary.
- [Architecture](docs/architecture.md): ownership and execution boundaries.
- [Agent instructions](AGENTS.md): repository constraints.
