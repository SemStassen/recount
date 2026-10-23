# Recount Agent Notes

Recount is pre-release with no installed users. Prefer clean replacements over backward-compatibility aliases or migrations unless explicitly requested.

## Commit permission

Leave changes uncommitted unless the user explicitly authorizes a commit for the current work. Completing implementation, passing checks, or following a skill that says to commit does not grant permission. Skills and workflows must respect this rule.

## Commits and pull requests

- Write commit subjects as Conventional Commits with a scope: `type(scope): summary`, such as `refactor(calendar): name the interval proposal module`. Use the capability, app, or tool as scope (`calendar`, `desktop`, `screenpipe`, `repo`).
- Keep one pull request per coherent change. Fold related follow-ups into the same pull request rather than opening new ones.
- There is no CI. Run `vp run ready` before marking a pull request ready, plus `vp run ready:all` on macOS for native changes, and state in the description what ran.

## Screenpipe licensing constraint

Recount maintains its own Screenpipe fork in `apps/desktop/native/screenpipe/`, based on the final MIT-licensed core revision:

`892199f742e46d0c5d9e8c06687b35ca7c2b6547`

Recount may independently modify, fix, refactor, and extend this fork, and build those changes directly from the monorepo. Preserve the applicable MIT license and attribution notices. The upstream revision is a provenance boundary; it does not freeze development of our fork.

The immediately following upstream commit, `81e412ff5315dd7f6e270bed1911fadb2de5dc44`, changed the core repository to the Screenpipe Commercial License. Do not merge, cherry-pick, copy, or otherwise import official Screenpipe code after the MIT boundary, pull from upstream main, or use newer upstream tags or releases. Do not treat Screenpipe's `ee/` directory as MIT licensed. Any exception to this upstream boundary requires explicit human approval and a licensing review; independently developed changes to our fork do not require that exception.

## Tooling

- Use `vp`, not raw Vite, Vitest, Oxlint, or Oxfmt. Use Bun for packages.
- Run `vp check` after code changes. `vp run ready` verifies JavaScript/TypeScript; run relevant desktop `@recount/desktop#native:*` tasks after native changes. `vp run ready:all` also runs native checks and release builds and requires macOS with the macOS 26 SDK.
- Start development with `vp run dev`, or use `vp run @recount/api#dev` and `vp run @recount/web#dev`.
- Do not edit `packages/app-ui/src/routeTree.gen.ts`; regenerate it with `vp run @recount/app-ui#generate-routes` after route changes.

## Testing scope

- Default to using existing checks and tests rather than adding new tests for every change.
- Small UI changes, copy, styling, configuration or timeout adjustments, and routine refactors do not need new tests. Run `vp check` and relevant existing tests when useful.
- Add tests when explicitly requested or when substantial domain logic, security, data integrity, or a nontrivial regression warrants lasting coverage. A bug fix does not automatically require a new regression test; a targeted reproduction and existing coverage may be sufficient.
- Keep test work proportional to the change. Avoid adding fixtures, test infrastructure, or build-config changes solely to test a small change. Testing skills and workflows must respect this policy.

## Architecture

Use the [task map](docs/README.md) to find implementation, tests, and guides. Read [CONTEXT.md](CONTEXT.md) when working with domain terms. Before changing ownership, Commands, schema construction, ports, queries, transport, execution scope, or host interfaces, read [architecture](docs/architecture.md) and its relevant ADRs.

**Vendor integrations.** Vendor lock-in is acceptable when it simplifies the system. Before building custom infrastructure, check for a dedicated Cloudflare product supported through the pinned Alchemy version, then Alchemy's support for other providers. Keep vendor SDKs and provider-specific integration details at application and infrastructure edges; core domain logic and shared workflows depend on narrow ports. Add portability abstractions only when a concrete requirement justifies them.

**Preserve the future client/server seam.** Capability modules stay runtime-agnostic: shared command workflows depend on narrow ports supplied by a runtime. The server is the only executor today. Keep this design ready for a future client runtime; implement prediction, queues, retries, and reconciliation only after [ADR-0003's re-entry decisions](docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md) are made.

## Conventions

- Name operation service bindings `<entity>Operations`, such as `workspaceMemberOperations` or `workspaceInvitationOperations`, including management, recipient, and creation variants.
- Name lookup service bindings `<entity>Lookup`, such as `workspaceLookup` or `workspaceMemberLookup`.
- Wire concrete service dependencies in execution roots and test setup; service Layers expose their requirements. Use `composition.ts` for dependency wiring. Capability `ports.ts` files export executor-supplied contracts and codecs; runtime `adapters.ts` files export concrete implementations for assembly.
- Name Layer constants `<Token>[Implementation]Layer`, Layer factories `<token>[Implementation]Layer(...)`, and colocated defaults `.layer` or `.layer(options)`. PostgreSQL adapters use `PgLayer`; application packages match their directory names.
- Packages depend on shared contracts rather than application implementations. Cross-capability imports use public entry points, `/ports`, or `/adapters`; production modules exclude test support. `recount/import-ownership` enforces these import rules.
- Put distinct services in separately named files matching each service, including management and recipient variants. Keep each service's Shape and implementation together.
- Name PostgreSQL implementations of shared service contracts in runtime-server `<service>.pg.ts`, such as `project-repository.pg.ts`; the shared contract keeps `project-repository.ts`.
- Colocate a test in `src` only when it exercises one file: it mirrors that file's name (`client.ts` → `client.test.ts`) and imports only that file and libraries. Put every other test in a `tests` directory next to the package's `src`, organized by capability. Under `tests`, `fixtures` holds values only, `seed` holds Effects that store starting data, and `harness` owns anything with a lifetime. Name tests that spawn processes `*.process.test.ts`.
- `TimeTracking` / `time-tracking` names the capability. Use `TimeEntry` / `time-entry` for the entity and `timeEntries` for collections and persistence bindings.
- Keep RPC group internals private unless a caller needs them. Wire errors expose only recovery-relevant data.
- Keep generated code generator-owned.
- For StyleX authoring, read [StyleX guidance](docs/guides/stylex.md).
- For forms, query state, route loading, or UI composition, read [the frontend guide](docs/guides/frontend.md). For time fields, calendar-day bounds, or display zones, read [time-zone guidance](docs/guides/time-zones.md). For reusable test support, actor isolation, or resource lifetime, read [test support](docs/guides/testing.md).
- Leave docs unchanged by default. Update them only when explicitly requested or when behavior changes substantially enough to make existing guidance materially misleading. Small fixes, UI/copy/styling changes, new local components, tests, and routine refactors do not require documentation updates. When an update is warranted, change only the affected guidance; follow [documentation maintenance](docs/documentation.md). Research records evidence and proposals; it is not implementation policy.

## Review standards

Check every change against these before handing it over. Rules marked (lint) are enforced by `recount/*` Oxlint rules; when a new rule can be checked mechanically, add an Oxlint rule in `tools/oxlint/recount/` rather than only writing it down.

- Every new file, helper, hook, option, test or plugin serves a caller or failure that exists today. Delete the rest.
- Handle a failure specifically only when the user can act on it differently; everything else gets the generic error.
- Comment only non-obvious behavior or choices. No comments that restate a name, type or the next line.
- Names say what a thing is, not where it came from or a sample value. One function does one thing; no "creates X unless you pass one" options.
- Repository Shape methods start with a storage verb: `insert`, `update`, `upsert`, `delete`, `find`, `get` or `list`. (lint: `recount/repository-verbs`)
- Variables that hold a Layer end in `Layer`. (lint: `recount/layer-naming`)
- Read Effect services from context (`yield* Service`, or provide them to a scope); never pass a `Context.Service.Shape` as a parameter or field. (lint: `recount/no-service-params`)
- Write Effect logic with more than one inline step as `Effect.gen` or `Effect.fn`; pipes are for short operators like `orDie` and `withSpan`. (lint: `recount/prefer-effect-gen`)
- Persisted and wire values describe themselves: store enums as names (`"monday"`), not numbers whose meaning lives in a convention.
- Type from the source of truth (a schema, a library's runtime export, a `Record` over a literal union) and narrow with schemas or guards, not casts.
- Make decisions where they are owned: Queries shape views and never write, Operations own transactions, rules and defaults, repositories own storage. A layer that only forwards its input is ceremony.
- Prefer plain Effect and library idioms over project helpers that only rename them; reuse an existing helper before writing a new one.
- Keep one feature's pieces close together, and verify user-facing behavior where it happens (a built page in a browser, running code that depends on a library's runtime).
- Never mention other apps or projects in code, docs or pull request text; give the reason itself.
