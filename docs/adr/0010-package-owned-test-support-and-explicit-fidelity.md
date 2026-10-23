---
status: accepted
---

# Package-owned test support and explicit fidelity

Date: 2026-10-09.

## Context

Existing tests already used real migrated storage and actor-bound execution. Repeated identity seeding, substitute-service boilerplate, and resource setup made those guarantees harder to test. The solution is reusable package-owned support, with the behavior under test kept real.

## Decision

- Keep fixtures, test services, and focused scoped harnesses with the package owning their behavior. Use `tests` directories and dedicated `./tests/...` exports for actual cross-package consumers; production entry points exclude helpers.
- Fixtures construct values, seeds store starting rows and their relationships, and harnesses own resource acquisition and cleanup. Each test chooses its actor explicitly; seeding chooses no authority. Rebuild actor-bound services per execution while reusing the acquired infrastructure.
- Share definitions rather than live mutable runtimes. Allocate substitute state during acquisition, record calls on execution, return observation snapshots, and fail descriptively for unconfigured methods.
- Keep real operations, SQL adapters, transactions, and transport when those are the guarantees being tested. PGlite does not establish native PostgreSQL contention, pool behavior, or real Electron process lifetime.
- Use the existing Effect runner and time/synchronization facilities. Test-local scopes do not reset suite-shared services. Cleanup belongs to the acquirer and runs before deleting resource files.

## Consequences and alternatives

Focused setup stays explicit while repeated mechanics become reusable. A global test-support package, all-capabilities harness, generic fixture DSL, and blanket repository/transaction mocks would obscure ownership and fidelity. Small local substitutes remain appropriate for narrow guarantees.

Amended 2026-10-23: server tests run the production execution graph through one runtime layer, with `asMember` and `asUser` choosing the actor per execution, instead of a harness per capability. This is not the all-capabilities harness rejected above, which meant test-only stand-ins for every capability. The runtime layer adds no capabilities of its own: it is the graph that ships, with real storage, and its external ports (mail, encryption) die unless a test provides them.

At acceptance, database snapshot optimization was deferred until setup cost was measured. Measured on 2026-10-22, restoring the archived snapshot took 0.6 to 4.6 seconds per test under load, so the helper now migrates once per run in a global setup and copies the migrated files into a fresh in-memory database per acquisition; no live database is shared. [Test support](../guides/testing.md) owns current APIs, lifetime rules, examples, and verification. [Testing scope](../../AGENTS.md#testing-scope) determines when new coverage is warranted.

## Remaining coverage work

The foundation is implemented; the following are follow-ups, not guarantees supplied by the harness or a mandate to build all infrastructure immediately:

1. Broaden Time Tracking coverage for duplicate active Timers, missing/already-completed targets, invalid intervals, and failed-write preservation. Initial stop/edit/delete ownership and multi-actor isolation tests exist.
2. Verify authorization across point reads and transport as well as lists and writes. Completed Time Entry point reads are deliberately Workspace-scoped while lists and writes are owner-scoped (see the Workspace Member entry in [CONTEXT.md](../../CONTEXT.md)); tests should pin that policy rather than treat the point read as a leak.
3. Exercise repeat imports, provider failures, disconnection relationship retention, and atomic rollback with real internal workflows.
4. Add a narrow native PostgreSQL lane for critical concurrency and locking behavior, such as simultaneous Timer starts.
5. Add a small persistence journey and separate real Electron smoke where warranted, then wire the chosen verification lanes into CI gates. None is established merely by passing the current suites.

Prioritize product guarantees over additional helper abstractions. Unexpected external-I/O guards, scoped process diagnostics, and database setup optimizations are candidates when concrete scenarios justify them, not implemented features implied by this decision.

## External evidence

The October 2026 inspection followed selected helpers into consumers where public source allowed. It did not execute upstream suites, measure performance/flakiness, exhaustively audit CI, or rank overall coverage. Zero's public tree omits some server tests, so its server harness is weaker consumer evidence. Shared state, unchecked casts, suppressed cleanup failures, and version-specific runners in some references are caveats, not patterns to inherit. The immutable snapshots below preserve the source basis without requiring the separate research reports.

| Inspected snapshot | Influence and limit |
| --- | --- |
| [Effect](https://github.com/Effect-TS/effect/tree/ebe487f88846a131faa0c61a5f65f80187782e52) | Runner scopes, cancellation, test clocks, and the distinction between per-test and block-shared Layers; verify installed-version semantics |
| [Hazel](https://github.com/HazelChat/hazel/tree/0126176e02b581aa5d243d68c6d60c09b59db6c5) | Actor/membership fixtures, real policy execution, and native PostgreSQL checks; avoid environment-erasing casts |
| [Maple](https://github.com/MapleTechLabs/maple/tree/d72031c3cd6349cb6c84ce001bdfaae4cba89eef) | Fail-fast typed ports, fresh PGlite state, and separate native PostgreSQL coverage; do not copy snapshot internals without measured need |
| [Executor](https://github.com/UsefulSoftwareCo/executor/tree/61b61a159b0003adac61104187fc0bcc8f28f15f) | Package-owned test exports, scoped real workspace/HTTP harnesses, and request-scope tests; broad convenience defaults are not authorization proof |
| [OpenCode beta](https://github.com/anomalyco/opencode/tree/e5ecb5719de37759e06c57ff05ffc668e98f6f30) | Ordinary and test-control tokens, acquisition-local state, lazy observations, and arrival gates; do not transplant its custom Bun runner |
| [Overseer](https://github.com/dmmulroy/overseer/tree/9810d13bb930144ba92a00bc99401fcb886cb8e7) | Deterministic value factories and real lifecycle acceptance scenarios; deployment/evidence infrastructure is disproportionate here |
| [Element](https://github.com/element-hq/element-web/tree/263a2b56d933711bd0c35637c79bee51f157e110) | Distinct IPC adapters and real Electron fixtures with isolated profiles; acquisition must own closure, not an optional consumer fixture |
| [Octo](https://github.com/Mininglamp-OSS/octo-web/tree/2263d77bdb3560593aa39d1b76dc64cb51c736f2) | Controllable asynchronous fakes and unexpected-network detection; browser host fixtures are not native Electron proof |
| [Tailscale](https://github.com/tailscale/tailscale/tree/76648a00fd8156e56e75b84926d484abf55ee7f7) | Owned process/server environments, readiness, and awaited process termination; do not reproduce its integration framework |
| [Medusa](https://github.com/medusajs/medusa/tree/f274f4e0739e487733354f329f2f29ad673a8647) | Separate payload builders and real module/full-app runners; published utility packages and template restore solve larger-scale needs |
| [Vendure](https://github.com/vendurehq/vendure/tree/d40d41f387ac8e1047e665fd9ed572911937a17a) | Useful environment handles and private service fixtures; cached suite seeds and ordered cases are not our default isolation |
| [Twenty](https://github.com/twentyhq/twenty/tree/c168183b17e89fbc8747f8ed333d90466ebf85f4) | External-provider substitutes around real import pipelines; draining jobs does not reset shared application records |
| [Zero](https://github.com/rocicorp/mono/tree/12a36dcfecd8aaa94f60d75f99d99f7cc9bb1d9b) | Disposable database handles and deterministic protocol events; public server-consumer evidence is incomplete |
| [Plane](https://github.com/makeplane/plane/tree/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c) | Coherent relational fixtures and separate cache isolation; framework database reuse is not permission for record leakage |
| [OpenChart](https://github.com/longsurf-ai/openchart/tree/546a71cbbf91140510bd852df4aa5e4d74b494af) | Capability-specific scoped harnesses with real storage and controlled model streams; retain Recount's database and runner choices |

Representative implementations: [OpenCode's two-token fake](https://github.com/anomalyco/opencode/blob/e5ecb5719de37759e06c57ff05ffc668e98f6f30/packages/ai/src/testing.ts#L114-L229), [Maple's fail-fast service factory](https://github.com/MapleTechLabs/maple/blob/d72031c3cd6349cb6c84ce001bdfaae4cba89eef/packages/backend/src/testing/warehouse-test-support.ts#L1-L24), [Executor's workspace harness](https://github.com/UsefulSoftwareCo/executor/blob/61b61a159b0003adac61104187fc0bcc8f28f15f/packages/core/sdk/src/test-config.ts#L145-L281), and [OpenChart's processor harness](https://github.com/longsurf-ai/openchart/blob/546a71cbbf91140510bd852df4aa5e4d74b494af/server/agent/processor/processor.test-utils.ts). Borrow their design ideas, not later code from pinned dependencies or unreviewed licensed implementations.
