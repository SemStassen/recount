# Development

Install Git, Docker, Bun and [Vite+](https://viteplus.dev/guide/), start Docker, then follow the root [README](../../README.md). `.node-version` and `devEngines.packageManager` pin Node.js and Bun; run `vp run ready` after upgrading either.

## Local stack

`vp run dev` runs Alchemy's local stage: it starts Docker PostgreSQL on `127.0.0.1:15432` ([connection](../../packages/db/src/local-database.ts), [container](../../packages/deployment/src/local-database.ts)), applies checked-in migrations, then starts the API Worker on `http://localhost:8004` with web and notifications. Use the web URL it prints. Run it again after pulling new migrations.

- Local state lives in `.alchemy/` and the `recount_postgres-data` volume; run one local stack at a time.
- Drizzle and reset commands use the fixed local connection, not `DATABASE_URL`. `vp run @recount/db#db:reset` is destructive.
- Standalone Vite hosts, including desktop (`http://localhost:3001`), do not get Alchemy's URL binding: set `VITE_BACKEND_URL=http://localhost:8004` in `.env.development`. Only `VITE_` values reach the frontend.
- Local email is not sent: the notifications Worker logs recipients, OTPs and invitation links. Those logs contain secrets.
- Local Hyperdrive connects without TLS and does not reproduce production pooling.

## Compiler and editor

`bun install` patches TypeScript and Vite+'s Oxlint with `@effect/tsgo` (the `prepare` script); keep their pinned versions compatible and restart language servers after dependency changes. Effect diagnostics that are errors fail `vp check`; warnings do not. Lint rules live in [the Oxlint config](../../tools/oxlint/config.ts), formatting in [the Oxfmt config](../../tools/oxfmt/config.ts).

Each package owns its tsconfig, extending a [base](../../packages/config/src/base.tsconfig.json), [browser](../../packages/config/src/browser.tsconfig.json) or [server](../../packages/config/src/server.tsconfig.json) preset. Packages export source directly, without project references or declaration builds. Typings do not prove runtime portability, so shared code still avoids host-specific dependencies.

Zed's [project settings](../../.zed/settings.json) use the patched compiler; install the **TypeScript Language Server** (`tsgo`), **Oxc** and, for Swift, **Swift** extensions. Rust settings point rust-analyzer at the [fork's Cargo workspace](../../apps/desktop/native/screenpipe/Cargo.toml) with its own `target/rust-analyzer`. The [SourceKit-LSP config](../../.sourcekit-lsp/config.json) passes `-parse-as-library` for the standalone Swift classifier, which needs Xcode with the macOS 26 SDK.
