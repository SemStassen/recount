# Recount

Recount records work performed by people in shared workspaces.

## Start here

- [Documentation and task map](docs/index.md): find the code, tests, and guide for a change.
- [Domain vocabulary](CONTEXT.md): product terms and ownership.
- [Module and runtime architecture](docs/module-and-runtime-architecture.md): current execution and the intended future client/server seam.
- [Agent instructions](AGENTS.md): repository constraints and tooling.

The server is authoritative today. Capability modules stay runtime-agnostic so a future client runtime can supply its own adapters and execute shared command workflows. Prediction, delivery queues, retries, and reconciliation are deferred; [ADR-0003](docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md) records the decisions required before implementation.

## Development

```sh
vp run ready       # check, test, and build
vp run lint:ast-grep # test and scan all configured AST lint rules
vp run dev         # backend and web app
vp run dev:all     # backend, web app, desktop app, and recorder
```

Use Bun for packages and `vp` for development and verification. Package manifests own their available commands. For desktop prerequisites and process lifetimes, see [Recount Desktop](apps/desktop/README.md).

For proportionate validation and when to add tests, follow [testing scope](AGENTS.md#testing-scope).
