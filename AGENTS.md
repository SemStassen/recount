# Recount Agent Notes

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

## Architecture

Read [the architecture guide](docs/module-and-runtime-architecture.md) and relevant ADRs before changing domain or execution boundaries.

- Dependency direction is `@recount/kernel <- {modules, protocol} <- runtime-server <- backend/web`.
- `kernel` owns IDs, primitives, actors, and generic repository errors. Capability modules own domain behavior and command-side ports. Runtime-server owns database adapters and operations. Protocol owns browser-safe RPC contracts.
- Keep entities explicit Effect schemas. Use `Patch` for sparse changes; merge it into an entity before validating the complete result.
- Decode unknown values at edges. Use `.make` for trusted canonical values and `.makeEffect` to materialize Commands.
- Create Commands only for caller intent crossing transport or a shared future-runtime workflow. Construct system-derived entities directly.
- Repositories are command-side only. Runtime query services own caller-facing reads.
- An optimistic client runtime is deferred. Do not add one until ADR-0003's re-entry decisions are made.
- Shared interface code must not depend directly on Electron or host APIs. Model host-specific capabilities as narrow browser-safe interfaces supplied by the web or desktop composition root. Capability operations may return environment-free Effects with recovery-relevant tagged errors.

## Conventions

- Colocate tests in `src` only when they directly exercise one file's isolated behavior. Put tests that exercise collaboration across files in a `tests` directory next to the package's `src`, organized by capability. Apply the same scope rule to fixtures: shared or integration fixtures belong under `tests`.
- `TimeTracking` / `time-tracking` names the capability. `TimeRecord` / `timeRecords` names the persisted record and table.
- Keep RPC group internals private unless a caller needs them. Wire errors expose only recovery-relevant data.
- Do not hand-edit generated code.
- For StyleX authoring, read [docs/stylex.md](docs/stylex.md).
