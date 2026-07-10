# Recount Agent Notes

## Tooling

- Use Vite+ (`vp`) rather than raw `vite`, `vitest`, `oxlint`, or `oxfmt`; package management is Bun via `vp install` / `bun.lock`.
- The repo requires Node `>=22.18.0` and Bun `1.3.14` (`package.json` `devEngines` can download Bun on fail).
- Run `vp install` after pulling dependency changes; `bunfig.toml` sets `install.peer = false`.
- `vp check` formats, lints, and type-checks using the root `vite.config.ts`; pre-commit runs `bun x vp check` and stages fixes.
- Full verification is `vp run ready`, which runs `vp check && vp run -r test && vp run -r build`.
- List task names with `vp run`; run one task as `vp run package#task` or filter with `vp run -r --filter <package-or-path> <task>`.

## Common Commands

- Frontend dev server: `vp run @recount/interface#dev` on port `3000`.
- Do not use root `vp run dev` unless you first fix `package.json`; it currently points at missing `website#dev`.
- Backend dev server: `vp run @recount/backend#dev`; it loads root `.env.local` and `apps/backend/.env.local`.
- Frontend tests: `vp run @recount/interface#test`; there are currently no checked-in `*.test` / `*.spec` files elsewhere.
- Build all package tasks: `vp run -r build`; currently only `@recount/interface` has a `build` script.
- Drizzle dev DB tasks live on `@recount/db`: `db:generate`, `db:migrate`, `db:pull`, `db:push`; all load root `.env.local` and use `packages/db/drizzle-dev.config.ts`.
- Sketchpad smoke test: `vp run @sketchpad/optimistic-mvp#smoke`.
- Cleanup is destructive for generated/cache dirs across the repo: `vp run clean` removes `node_modules`, `.vite-plus`, `dist`, coverage, logs, and `*.tsbuildinfo`.

## Package Map

- Workspaces are `packages/*`, `packages/modules/*`, `apps/*`, `tools/*`, and `tools/sketchpad/*`.
- `apps/backend/src/index.ts` is the Bun/Effect HTTP entrypoint; `/health` is local, auth is mounted at `/api/auth/*` via Better Auth.
- `packages/interface` is the React 19 + TanStack Router app; `packages/interface/src/main.tsx` wires `routeTree.gen.ts`.
- `packages/ui` exports StyleX components and tokens for the interface.
- `packages/core` owns branded IDs, primitives, `RepositoryError`, and `EntitySchema` variants (`entity`, `create`, `patch`, `draft`).
- `packages/modules/*` are intended to stay runtime-independent Effect domain modules; runtime adapters belong in `packages/runtime-server` or eventually `packages/runtime-client`.
- `packages/db` owns Drizzle schema and the `Database` layer; server repository layers adapt module repository services to Drizzle.
- `packages/runtime-client` currently depends on Postgres/Drizzle despite the target browser-safe role; treat it as unfinished, not as a frontend-safe boundary.
- `tools/sketchpad/optimistic-mvp` is a throwaway demo of the shared optimistic command architecture, not production app code.

## Generated And Configured Code

- Do not hand-edit `packages/interface/src/routeTree.gen.ts`; regenerate with `vp run @recount/interface#generate-routes` after route file changes.
- Route files live under `packages/interface/src/routes`; TanStack Router auto-code-splitting is enabled in `packages/interface/vite.config.ts`.
- StyleX is compiled by `@stylexjs/unplugin` in `packages/interface/vite.config.ts`; it includes both `packages/interface/src` and `packages/ui/src` and disables runtime injection.
- React Compiler is enabled through `@vitejs/plugin-react` plus the Rolldown Babel plugin; avoid adding manual memoization unless measurements or existing patterns justify it.
- TypeScript configs extend `@recount/config`; base config is strict, `moduleResolution: Bundler`, `allowImportingTsExtensions`, `verbatimModuleSyntax`, and `noEmit`.
- Root lint config enables type-aware Oxlint, Ultracite, StyleX linting for `packages/interface` / `packages/ui`, and TanStack overrides for `packages/interface`.

## Architecture Notes

- The target dependency direction is `@recount/core <- packages/modules/* <- runtime-server/runtime-client <- interface`; preserve that direction when adding behavior.
- New domain behavior should prefer explicit command/result/changeset shapes like `@recount/time-tracking` over persistence-shaped methods like older `ProjectModule.createMany`.
- Shared modules should define ports with `Context.Service`; concrete database/cache/mail/auth implementations should be provided by runtime layers.
- Stable client-generated IDs and `commandId` are part of the optimistic reconciliation model; see `docs/shared-core-architecture.md` before changing command semantics.
- Use Effect schema/model patterns already in `packages/core` and modules rather than introducing parallel validation or error vocabularies.

## Agent skills

### Issue tracker

Issues and PRDs are tracked as local markdown files under `.scratch/`; external PRs are not a triage surface. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage roles use the default label vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Domain docs use a single-context layout: root `CONTEXT.md` plus root `docs/adr/`. See `docs/agents/domain.md`.
