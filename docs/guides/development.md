# Development

To set up:

1. Install Git, Docker, Bun and [Vite+](https://viteplus.dev/guide/).
2. Start Docker.
3. Follow the root [README](../../README.md).

`.node-version` and `devEngines.packageManager` pin Node.js and Bun. After you upgrade either, run `vp run ready`.

## Local stack

`vp run dev` runs the local Alchemy stage. It does these steps:

1. Starts Docker PostgreSQL on `127.0.0.1:15432` ([connection](../../packages/db/src/local-database.ts), [container](../../packages/deployment/src/local-database.ts)).
2. Applies the checked-in migrations.
3. Starts the API Worker on `http://localhost:8004`, with web and notifications.

Use the web URL that it prints. After you pull new migrations, run it again.

- Local state is in `.alchemy/` and in the `recount_postgres-data` volume. Run only one local stack at a time.
- Drizzle and reset commands use the fixed local connection, not `DATABASE_URL`. `vp run @recount/db#db:reset` deletes data.
- Standalone Vite hosts, which include desktop (`http://localhost:3001`), do not get the Alchemy URL binding. Set `VITE_BACKEND_URL=http://localhost:8004` in `.env.development`. Only `VITE_` values get to the frontend.
- Local email is not sent. The notifications Worker logs recipients, OTPs and invitation links. These logs contain secrets.
- Local Hyperdrive connects without TLS. It does not reproduce production pooling.

## Compiler and editor

`bun install` runs the `prepare` script. This script patches TypeScript and the Oxlint of Vite+ with `@effect/tsgo`. Keep their pinned versions compatible. After a dependency change, restart the language servers. Effect diagnostics at error level fail `vp check`. Warnings do not. Lint rules are in [the Oxlint config](../../tools/oxlint/config.ts). Formatting is in [the Oxfmt config](../../tools/oxfmt/config.ts).

Each package owns its tsconfig. The tsconfig extends a [base](../../packages/config/src/base.tsconfig.json), [browser](../../packages/config/src/browser.tsconfig.json) or [server](../../packages/config/src/server.tsconfig.json) preset. Packages export source directly, without project references or declaration builds. Typings do not prove runtime portability, so shared code must not use host-specific dependencies.

Zed's [project settings](../../.zed/settings.json) use the patched compiler. Install these extensions:

- **TypeScript Language Server** (`tsgo`)
- **Oxc**
- **Swift**, for Swift

The Rust settings point rust-analyzer at the [Cargo workspace of the fork](../../apps/desktop/native/screenpipe/Cargo.toml), with its own `target/rust-analyzer`. The [SourceKit-LSP config](../../.sourcekit-lsp/config.json) passes `-parse-as-library` for the standalone Swift classifier. The classifier needs Xcode with the macOS 26 SDK.
