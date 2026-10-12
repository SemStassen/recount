# Recount Agent Notes

Recount is pre-release with no installed users. Prefer clean replacements over backward-compatibility aliases or migrations unless explicitly requested.

## Commit permission

Leave changes uncommitted unless the user explicitly authorizes a commit for the current work. Completing implementation, passing checks, or following a skill that says to commit does not grant permission. Skills and workflows must respect this rule.

## Screenpipe licensing constraint

Recount currently uses Screenpipe code from the final MIT-licensed core revision:

`892199f742e46d0c5d9e8c06687b35ca7c2b6547`

Never update Screenpipe beyond this commit without explicit human approval and a licensing review. The immediately following commit, `81e412ff5315dd7f6e270bed1911fadb2de5dc44`, changed the core repository to the Screenpipe Commercial License.

Do not pull from Screenpipe main, use newer tags or releases, cherry-pick or copy later code, automatically update this dependency, or treat code under Screenpipe's `ee/` directory as MIT licensed. The pinned commit is a hard upper boundary.

## Tooling

- Use `vp`, not raw Vite, Vitest, Oxlint, or Oxfmt. Use Bun for packages.
- Run `vp check` after code changes. Full verification is `vp run ready`.
- Start development with `vp run dev`, or use `vp run @recount/backend#dev` and `vp run @recount/web#dev`.
- Do not edit `packages/interface/src/routeTree.gen.ts`; regenerate it with `vp run @recount/interface#generate-routes` after route changes.

## Testing scope

- Default to using existing checks and tests rather than adding new tests for every change.
- Small UI changes, copy, styling, configuration or timeout adjustments, and routine refactors do not need new tests. Run `vp check` and relevant existing tests when useful.
- Add tests when explicitly requested or when substantial domain logic, security, data integrity, or a nontrivial regression warrants lasting coverage. A bug fix does not automatically require a new regression test; a targeted reproduction and existing coverage may be sufficient.
- Keep test work proportional to the change. Avoid adding fixtures, test infrastructure, or build-config changes solely to test a small change. Testing skills and workflows must respect this policy.

## Architecture

Use the [task map](docs/index.md) to find implementation, tests, and guides. Read [CONTEXT.md](CONTEXT.md) when working with domain terms. Before changing module ownership, Commands, repositories, transport, or execution scope, read [the architecture guide](docs/module-and-runtime-architecture.md) and its relevant ADRs.

**Preserve the future client/server seam.** Capability modules stay runtime-agnostic: shared command workflows depend on narrow ports supplied by a runtime. The server is the only executor today. Keep this design ready for a future client runtime; implement prediction, queues, retries, and reconciliation only after [ADR-0003's re-entry decisions](docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md) are made.

- Dependency direction is `@recount/kernel <- {modules, protocol} <- runtime-server <- backend/web`.
- `kernel` owns IDs, primitives, actors, and the generic Transaction port. Capability modules own domain behavior and command-side ports. Runtime-server owns database adapters and operations. Protocol owns browser-safe RPC contracts.
- Keep entities explicit Effect schemas. Use `Patch` for sparse changes; merge it into an entity before validating the complete result.
- Decode unknown values at edges. Use `.make` for trusted canonical values and `.makeEffect` to materialize Commands.
- Create Commands for materialized defaults or intent at the shared future-runtime seam. Server-only actions may pass decoded canonical inputs directly when a Command would only copy them. Construct system-derived entities directly.
- Repositories are command-side only. Runtime query services own caller-facing reads.
- Shared interface code must not depend directly on Electron or host APIs. Model host-specific capabilities as narrow browser-safe interfaces supplied by the web or desktop composition root. Capability operations may return environment-free Effects with recovery-relevant tagged errors.

## Conventions

- Name operation service bindings `<entity>Operations`, such as `workspaceMemberOperations` or `workspaceInvitationOperations`, including management, recipient, and creation variants.
- Name lookup service bindings `<entity>Lookup`, such as `workspaceLookup` or `workspaceMemberLookup`.
- Wire concrete service dependencies in execution roots and test setup; service Layers expose their requirements. Capability `composition.ts` files contain explicit re-exports for assembly, with no dependency wiring.
- Put distinct services in separately named files matching each service, including management and recipient variants. Keep each service's Shape and implementation together.
- Colocate tests in `src` only when they directly exercise one file's isolated behavior. Put tests that exercise collaboration across files in a `tests` directory next to the package's `src`, organized by capability. Apply the same scope rule to fixtures: shared or integration fixtures belong under `tests`.
- `TimeTracking` / `time-tracking` names the capability. `TimeRecord` / `timeRecords` is the persisted-record naming direction. Current entity and file names still use `TimeEntry` / `time-entry`; use those to navigate existing code and keep any naming migration explicit.
- Keep RPC group internals private unless a caller needs them. Wire errors expose only recovery-relevant data.
- Do not hand-edit generated code.
- For StyleX authoring, read [docs/stylex.md](docs/stylex.md).
- For forms, query state, route loading, or UI composition, read [the frontend guide](docs/frontend.md).
- Update docs only when requested or when a meaningful change to architecture, behavior, setup, or workflows makes existing documentation misleading. Small UI changes, styling, local components, and routine refactors do not need guide or task-map updates. Follow [documentation maintenance](docs/documentation.md) when documentation work is warranted. Research records evidence and proposals; it is not implementation policy.
