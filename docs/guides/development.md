# Development setup

## Install and run

Run `bun install` first. The install hook patches TypeScript and Vite+'s Oxlint/type-aware engine with `@effect/tsgo`; keep their pinned versions compatible. Vite+ supplies Oxlint and Oxfmt; Vite/Vitest overrides keep transitive tooling aligned with that release. Desktop retains TypeScript 5 for `openapi-typescript`'s JavaScript compiler API, not for editor checking.

```sh
vp check           # formatting, lint rules, TypeScript, and Effect diagnostics
vp run ready       # check, test, and build
vp run lint:ast-grep # test and scan all configured AST lint rules
vp run dev         # backend and web app
vp run dev:all     # backend, web app, desktop app, and recorder
```

Use Bun for packages and `vp` for development and verification. Package manifests own their available commands. For desktop prerequisites and process lifetimes, see [Recount Desktop](../../apps/desktop/README.md).

## Editor and compiler

Zed's [project settings](../../.zed/settings.json) use the patched workspace compiler. Install the **TypeScript Language Server** (`tsgo`) and **Oxc** extensions, then restart language servers after installing or upgrading dependencies. Oxfmt formats on save; Oxlint checks on save and inherits the repository's type-aware rules.

Shared Effect options live in [the base config](../../packages/config/src/base.tsconfig.json). [Oxlint configuration](../../tools/oxlint/config.ts) owns lint rules and the Effect preset; [Oxfmt configuration](../../tools/oxfmt/config.ts) owns formatting. [vite.config.ts](../../vite.config.ts) composes both. Effect errors fail verification; warnings remain visible but non-blocking.

## Compiler environments

| Preset | Environment |
| --- | --- |
| [Base](../../packages/config/src/base.tsconfig.json) | Minimal web/disposal libraries required by kernel and Effect; no automatic ambient type packages |
| [Browser](../../packages/config/src/browser.tsconfig.json) | DOM iterability and React JSX |
| [Server](../../packages/config/src/server.tsconfig.json) | Node typings plus base web declarations needed by dependencies such as PGlite |

Typings do not enforce runtime portability. Shared code still avoids host-specific dependencies. Vite projects declare `vite/client` in `compilerOptions.types`; desktop adds Node and Vite typings to the browser preset. Packages own their tsconfigs; the root config covers tooling and infrastructure. Workspace packages export source directly, without project references or declaration builds.

Tsconfig schemas use Effect-tsgo's upstream JSON schema; compiler and lint binaries remain pinned. Restart language servers after dependency upgrades.

For proportionate validation and when to add tests, follow [testing scope](../../AGENTS.md#testing-scope).
