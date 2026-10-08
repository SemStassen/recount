# Recount

Recount records work performed by people in shared workspaces.

## Start here

- [Documentation and task map](docs/index.md): find the code, tests, and guide for a change.
- [Domain vocabulary](CONTEXT.md): product terms and ownership.
- [Module and runtime architecture](docs/module-and-runtime-architecture.md): current execution and the intended future client/server seam.
- [Agent instructions](AGENTS.md): repository constraints and tooling.

The server is authoritative today. Capability modules stay runtime-agnostic so a future client runtime can supply its own adapters and execute shared command workflows. Prediction, delivery queues, retries, and reconciliation are deferred; [ADR-0003](docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md) records the decisions required before implementation.

## Development

Run `bun install` first. The install hook patches TypeScript and Vite+'s Oxlint/type-aware engine with `@effect/tsgo`; keep their pinned versions compatible. Vite+ supplies Oxlint and Oxfmt; Vite/Vitest overrides keep transitive tooling aligned with that release. Desktop retains TypeScript 5 for `openapi-typescript`'s JavaScript compiler API, not for editor checking.

```sh
vp check           # formatting, lint rules, TypeScript, and Effect diagnostics
vp run ready       # check, test, and build
vp run lint:ast-grep # test and scan all configured AST lint rules
vp run dev         # backend and web app
vp run dev:all     # backend, web app, desktop app, and recorder
```

Use Bun for packages and `vp` for development and verification. Package manifests own their available commands. For desktop prerequisites and process lifetimes, see [Recount Desktop](apps/desktop/README.md).

### Editor feedback and TypeScript projects

Zed's [project settings](.zed/settings.json) use the patched workspace compiler. Install the **TypeScript Language Server** (`tsgo`) and **Oxc** extensions, then restart language servers after installing or upgrading dependencies. Oxfmt formats on save; Oxlint checks on save and inherits the repository's type-aware rules.

Shared editor Effect options live in [the base config](packages/config/src/base.tsconfig.json). The [Oxlint workspace](tools/oxlint/config.ts) owns lint rules and the recommended Effect preset; the [Oxfmt workspace](tools/oxfmt/config.ts) owns formatting. [vite.config.ts](vite.config.ts) composes both. Tsconfig JSON schemas use Effect-tsgo's upstream schema on GitHub; compiler and lint binaries remain pinned. Three presets describe project environments: base supplies the smallest tested web/disposal library set required by kernel and Effect, with no automatic ambient type packages; [browser](packages/config/src/browser.tsconfig.json) adds DOM iterability and React JSX; [server](packages/config/src/server.tsconfig.json) adds Node typings, retaining base's web declarations for dependencies such as PGlite. These typings do not enforce runtime portability; shared code must still avoid host-specific dependencies. Vite projects declare `vite/client` in `compilerOptions.types`, not triple-slash references. Desktop uses browser plus explicit Node and Vite typings. Packages use their own tsconfigs; the root config covers root tooling and infrastructure. Workspace dependencies export source directly, without TypeScript project references or declaration builds. `vp check` is the single static-check command. Effect errors fail verification; warnings remain visible but non-blocking.

For proportionate validation and when to add tests, follow [testing scope](AGENTS.md#testing-scope).
