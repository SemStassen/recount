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
- Root `vp run dev` starts the backend and interface together. It filters to those two packages, so it does not recursively invoke itself.
- Backend dev server: `vp run @recount/backend#dev`; it loads root `.env.local` and `apps/backend/.env.local`.
- Project tests: `vp run @recount/project#test` and `vp run @recount/runtime-server#test`. The interface has no test task until it has checked-in tests.
- Build all package tasks: `vp run -r build`; currently only `@recount/interface` has a `build` script.
- Drizzle dev DB tasks live on `@recount/db`: `db:generate`, `db:migrate`, `db:pull`, `db:push`; all load root `.env.local` and use `packages/db/drizzle-dev.config.ts`.
- Sketchpad smoke test: `vp run @sketchpad/optimistic-mvp#smoke`.
- Cleanup is destructive for generated/cache dirs across the repo: `vp run clean` removes `node_modules`, `.vite-plus`, `dist`, coverage, logs, and `*.tsbuildinfo`.

## Package Map

- Workspaces are `packages/*`, `packages/modules/*`, `apps/*`, `tools/*`, and `tools/sketchpad/*`.
- `apps/backend/src/serve.ts` is the Bun/Effect HTTP entrypoint; `/health` is local, auth is mounted at `/api/auth/*` via Better Auth.
- `packages/interface` is the React 19 + TanStack Router app; `packages/interface/src/main.tsx` wires `routeTree.gen.ts`.
- `packages/ui` exports StyleX components and tokens for the interface.
- `packages/kernel` owns branded IDs, generic primitives, and `RepositoryError`; capability-specific schema policy belongs in its domain module. Domain entities use explicit `Schema.Struct` schemas, or `Schema.TaggedStruct` only when they participate in a tagged union. Commands and sparse `Patch` schemas are explicit and reuse entity field schemas such as `Project.fields.name`. Constructor defaults belong on command fields and fire during `Command.makeEffect`. Complete-entity invariants use schema `check` filters; transitions merge patches before constructing the checked entity. Name sparse update data `Patch`, not `Update`.
- Command schemas exist only where caller intent crosses a seam — a transport boundary or a workflow a second runtime will re-execute. System-derived consequences of another operation construct entities directly via `Entity.make` (see ADR-0006; first application: no workspace-member command). Operations keep scope+command→entity assembly inline until a second caller shares that assembly or a second runtime must execute the decisions; then extract the Facade.
- Schema construction vocabulary: `decodeUnknown` at edges only (applies transforms like `Trim`, fails with typed `SchemaError`); `.make` for trusted internal construction of already-canonical values (checks run, transforms do not, failure throws as defect); `.makeEffect` materializes Commands (defaults fire, failures typed). Brands are erased at runtime — route derived plain strings through the branded schema's constructor. See ADR-0006.
- `packages/protocol` owns browser-safe execution contexts and versioned transport contracts. RPC contracts live under `packages/protocol/src/rpc`; concrete middleware layers and handlers do not belong there.
- Protocol group modules are the caller interface; keep individual RPC definitions and schemas private unless callers genuinely need them. Wire errors should expose only recovery-relevant data and must not echo identifiers already present in the request.
- `TimeTracking` / `time-tracking` is the capability name across modules, operations, and protocol procedure namespaces. Reserve `TimeRecord` / `timeRecords` for the persisted/domain record concept and the shared database table; do not use `time-records` as a capability or route namespace.
- `packages/modules/*` are runtime-independent Effect domain modules. Their command Facades and narrow command-side repository ports preserve the future prediction seam; concrete persistence adapters currently belong in `packages/runtime-server`.
- `packages/db` owns Drizzle schema and the `Database` layer; server repository layers adapt module repository services to Drizzle.
- An optimistic runtime, its synchronization source, delivery, retries, and reconciliation are deferred. Do not add client-runtime code before the re-entry conditions in ADR-0005 are decided.
- `tools/sketchpad/optimistic-mvp` is a throwaway demo of the shared optimistic command architecture, not production app code.

## Generated And Configured Code

- Do not hand-edit `packages/interface/src/routeTree.gen.ts`; regenerate with `vp run @recount/interface#generate-routes` after route file changes.
- Route files live under `packages/interface/src/routes`; TanStack Router auto-code-splitting is enabled in `packages/interface/vite.config.ts`.
- StyleX is compiled by `@stylexjs/unplugin` in `packages/interface/vite.config.ts`; it includes both `packages/interface/src` and `packages/ui/src` and disables runtime injection.
- React Compiler is enabled through `@vitejs/plugin-react` plus the Rolldown Babel plugin; avoid adding manual memoization unless measurements or existing patterns justify it.
- TypeScript configs extend `@recount/config`; base config is strict, `moduleResolution: Bundler`, `allowImportingTsExtensions`, `verbatimModuleSyntax`, and `noEmit`.
- Root lint config enables type-aware Oxlint, Ultracite, StyleX linting for `packages/interface` / `packages/ui`, and TanStack overrides for `packages/interface`.

## Architecture Notes

- The current dependency direction is `@recount/kernel <- {packages/modules/*, @recount/protocol} <- runtime-server <- interface`; preserve that direction when adding behavior. Capability modules may depend on other modules' exported contracts (errors, entities, commands) as long as the module graph stays acyclic; cross-capability orchestration belongs in runtime operation layers. See `docs/shared-core-architecture.md` and ADR-0005.
- New domain behavior should prefer explicit operation contracts and repository-backed workflows like `ProjectCommands` over persistence-shaped methods such as `createMany`. When adding a new capability end-to-end, follow `docs/adding-a-capability.md`.
- Shared modules should define ports with `Context.Service`; concrete database/cache/mail/auth implementations should be provided by runtime layers.
- Stable caller-intent IDs are materialized before prediction and transport. Generic command IDs and durable mutation receipts are deferred; see `docs/shared-core-architecture.md` before changing command semantics.
- Use Effect schema/model patterns already in `packages/kernel` and modules rather than introducing parallel validation or error vocabularies.

## Agent skills

### Issue tracker

Issues and PRDs are tracked as local markdown files under `.scratch/`; external PRs are not a triage surface. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage roles use the default label vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Domain docs use a single-context layout: root `CONTEXT.md` plus root `docs/adr/`. See `docs/agents/domain.md`.
