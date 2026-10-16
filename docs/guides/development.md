# Development setup

## Install and run

Install Git, Docker, Bun, and [Vite+](https://viteplus.dev/guide/) (`vp`). Start Docker before preparing the database. The root `.node-version` and `devEngines.packageManager` pin the runtime versions; use `bun install --frozen-lockfile` for a fresh clone. No Cloudflare, Neon, or GitHub credentials are required for local web/API development.

Run `bun install` after intentionally changing dependencies. The install hook patches TypeScript and Vite+'s Oxlint/type-aware engine with `@effect/tsgo`; keep their pinned versions compatible. Vite+ supplies Oxlint and Oxfmt; Vite/Vitest overrides keep transitive tooling aligned with that release. Desktop retains TypeScript 5 for `openapi-typescript`'s JavaScript compiler API, not for editor checking.

The API runs in Alchemy's local Worker runtime. The stack owns local PostgreSQL through Alchemy's native Docker resources and applies checked-in migrations before the local Hyperdrive/API starts:

Copy the development env file once, then run:

```sh
cp .env.development.example .env.development
vp run dev
```

[Local database declarations](../../deployment/local-database.ts) own PostgreSQL credentials and the fixed loopback port `127.0.0.1:15432`. Local Drizzle/reset commands use the same connection definition, independently of `DATABASE_URL`. Alchemy starts PostgreSQL, waits for health, and applies checked-in migrations before starting the API. The named volume `recount_postgres-data` persists across container replacement and server shutdown; only one local stack should use it at a time.

The stack loads `.env.development` for local keys and uses filesystem state under `.alchemy/`. Alchemy supplies the managed web app's API URL and binds its origin into the API automatically. Use the web URL printed at startup; the API listens on `http://localhost:8004`, and desktop development uses `http://localhost:3001`. `vp run @recount/api#dev` selects the API and its dependencies, including the web and notifications Workers.

Standalone Vite runs, including desktop, read the same env file but do not receive Alchemy's URL binding. Set `VITE_BACKEND_URL=http://localhost:8004` in `.env.development` for those hosts; production desktop builds need the production API URL in `.env.production`. Only `VITE_` values reach the frontend.

If startup fails, check Docker, port availability, and exported configuration overrides. Local email delivery renders messages and logs recipients, subjects, OTPs, and invitation links in the notifications Worker output without sending mail. These logs contain authentication secrets. `vp run @recount/db#db:reset` is destructive, not a normal setup step. Local Hyperdrive connects directly to PostgreSQL without TLS and does not reproduce production pooling. For production credentials and remote state, see [deployment setup](deployment.md).

```sh
vp check           # formatting, lint rules, TypeScript, and Effect diagnostics
vp run ready       # check, test, and build
vp run lint:ast-grep # test and scan all configured AST lint rules
vp run dev         # backend and web app
vp run dev:all     # backend, web app, desktop app, and recorder
vp run @recount/desktop#native:check # Rust collector check and Swift typecheck (macOS)
vp run @recount/desktop#native:build:dev # build/stage native tools for desktop development (macOS)
```

Use Bun for packages and `vp` for development and verification. Alchemy uses its native CLI through `vpx`; Drizzle and repository TypeScript scripts explicitly use Vite+-managed Bun. Vite+ manages its own Node.js tooling runtime separately from the selected package manager. Package manifests own their available commands. For desktop prerequisites and process lifetimes, see [Recount Desktop](../../apps/desktop/README.md).

Run `vp run dev` after pulling new migrations. The root `.node-version` and `devEngines.packageManager` pin Node.js and Bun; after upgrading either, run `vp run ready`. GitHub Actions is currently disabled.

## Editor and compiler

Zed's [project settings](../../.zed/settings.json) use the patched workspace compiler. Install the **TypeScript Language Server** (`tsgo`) and **Oxc** extensions, then restart language servers after installing or upgrading dependencies. Oxfmt formats on save; Oxlint checks on save and inherits the repository's type-aware rules.

Rust editor settings explicitly link [`apps/desktop/native/screenpipe/Cargo.toml`](../../apps/desktop/native/screenpipe/Cargo.toml), limit Cargo diagnostics to the edited package, and put language-server build artifacts under `target/rust-analyzer` so they do not contend with command-line builds. The fork’s pinned toolchain includes `rust-src` for standard-library navigation. Rust uses rustfmt; generated `target/` trees are excluded from editor scanning. VS Code recommends rust-analyzer and Swift extensions and selects their formatters per language.

For Swift in Zed, install the **Swift** extension. Its SourceKit-LSP server and swift-format are launched through `xcrun`, using the selected Xcode toolchain. The root [SourceKit-LSP configuration](../../.sourcekit-lsp/config.json) supplies `-parse-as-library` for standalone helpers without introducing a Swift package. Use Xcode with the macOS 26 SDK for the classifier; restart the language server after changing Xcode selection. Native task scope and development/release profiles are documented in the [build guide](../../apps/desktop/scripts/screenpipe/README.md).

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
