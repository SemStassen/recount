# Development setup

## Install and run

Install Git, Docker with Compose, Bun, and [Vite+](https://viteplus.dev/guide/) (`vp`). Start Docker before preparing the database. The root `.node-version` and `devEngines.packageManager` pin the runtime versions; use `bun install --frozen-lockfile` for a fresh clone. No Cloudflare, Neon, or GitHub credentials are required for local web/API development.

Run `bun install` after intentionally changing dependencies. The install hook patches TypeScript and Vite+'s Oxlint/type-aware engine with `@effect/tsgo`; keep their pinned versions compatible. Vite+ supplies Oxlint and Oxfmt; Vite/Vitest overrides keep transitive tooling aligned with that release. Desktop retains TypeScript 5 for `openapi-typescript`'s JavaScript compiler API, not for editor checking.

The API runs in Alchemy's local Worker runtime, using the existing Docker PostgreSQL database through a local Hyperdrive binding. Docker and migrations remain outside Alchemy:

Copy the root local example once. The working `.env.local` file is ignored; no cloud credentials or secret-generation step is needed:

```sh
cp .env.local.example .env.local

vp run dev:prepare
vp run dev
```

The root `.env.local.example` sets `DATABASE_URL` to the Compose database on `localhost:15432` (credentials and database are declared in `docker-compose.yml`). Local database connections require loopback and use no TLS. The stack's native Alchemy secrets provider loads only the root `.env.local` during local development, with process-environment overrides; the example auth secret, encryption key, trusted origins, and analytics settings are development-only presets. They are public local credentials, never suitable for production. Keep production credentials out of the examples and local development files. Web and desktop use Vite's native `envDir` pointed at the repository root; only `VITE_` values reach the frontend. Alchemy supplies the Worker auth URL and the deployed web app's backend URL. Development uses Alchemy's separate dev stage and local filesystem state under `.alchemy/`; it needs no Cloudflare or Neon credentials and does not create Neon resources. Production uses Neon and shared Cloudflare state. The API listens on `http://localhost:8004`, the web app on `http://localhost:3000`, and desktop on `http://localhost:3001`. Dev servers fail if their port is occupied so client URLs and trusted origins stay consistent.

`vp run @recount/backend#dev` starts only the Worker. Docker data persists in the Compose volume; stopping the development server does not stop or reset PostgreSQL. Local Hyperdrive does not reproduce production connection pooling.

If preparation fails, check that Docker is running and port 15432 is available. If startup fails, check ports 8004 and 3000 and remove exported application configuration overrides from your shell. Local migration commands reject a remote `DATABASE_URL`; keep that guard rather than bypassing it. Local email delivery logs OTPs and invitation payloads in the backend terminal; use those values for login testing. Stopping development preserves database data. `vp run @recount/db#db:reset` is an explicit destructive reset, not a normal setup step.

For production credentials and remote state bootstrap, see [deployment setup](deployment.md). Switching local development from an earlier remote-state setup starts fresh local resource state; the Docker database volume is independent.

```sh
vp check           # formatting, lint rules, TypeScript, and Effect diagnostics
vp run ready       # check, test, and build
vp run lint:ast-grep # test and scan all configured AST lint rules
vp run dev         # backend and web app
vp run dev:all     # backend, web app, desktop app, and recorder
```

Use Bun for packages and `vp` for development and verification. Alchemy, Drizzle, and repository TypeScript scripts explicitly use Vite+-managed Bun; Vite+ manages its own Node.js tooling runtime separately from the selected package manager. Package manifests own their available commands. For desktop prerequisites and process lifetimes, see [Recount Desktop](../../apps/desktop/README.md).

Run `vp run dev:prepare` after pulling new migrations as well as on first setup. It waits for PostgreSQL to be healthy before applying checked-in migrations; it preserves existing data. Development migration, schema, and reset commands share the Worker's loopback database guard, so an exported remote `DATABASE_URL` is rejected. Then start the app with `vp run dev`. These are separate commands so restarting the app does not repeat database preparation.

The root `.node-version` pins Node.js for Vite+; `devEngines.packageManager` pins Bun. After upgrading either runtime, run `vp run ready`. GitHub Actions is currently disabled.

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
