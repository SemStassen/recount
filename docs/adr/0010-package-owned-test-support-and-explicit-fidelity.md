---
status: accepted
---

# Package-owned test support and explicit fidelity

Date: 2026-10-09.

Recount needs important behavior to be straightforward to test without replacing that behavior with convenient mocks. Use package-owned fixtures, typed dependency substitutes, and focused scoped harnesses; share definitions rather than live mutable runtimes. Keep real operations, SQL adapters, transactions, and transport wherever those are the guarantees under test. This improves test ergonomics without mistaking a clean harness or passing suite for comprehensive coverage.

## Context

The existing suites already exercised real migrated databases, cross-capability writes, request actor rebinding, and recorder RPC. The problem was repeated identity seeding, service-shape boilerplate, and resource setup—not the absence of a testing framework. Source inspection of the 15 repositories referenced in `opencode.jsonc` informed the decision below. Their useful patterns are complementary; there is no universal upstream layout to reproduce.

## Ownership and composition

- Keep reusable support with the package owning its behavior or resource. Use `tests/fixtures`, `tests/services`, and `tests/harness` when those distinctions are useful, not as mandatory empty directories. All Recount-owned support directories and package subpaths use `tests`, not `testing`.
- Fixtures construct canonical values or seed coherent relationships and return explicit IDs and actors. They do not acquire a runtime or silently choose authority. Leave unusual relationships, malformed inputs, the action under test, and assertions visible in the scenario.
- Test services implement existing dependency contracts. Production code consumes the ordinary service token; a separate test-control token may expose observations or synchronization for the same implementation. Small immutable one-off substitutes may stay local; not every stub needs an exported Layer or control service.
- Harnesses compose a particular collaboration and own its resource lifetime. Ordinary capability tests explicitly select their real operations, queries, and adapters. Use the full production request graph when its wiring or request scope is the subject of the test, rather than forcing unrelated encryption/provider dependencies into every capability test.
- Export ordinary helper modules through dedicated `./tests/...` subpaths only when actual cross-package consumers need them. Keep helpers out of production barrels and never import a `*.test.ts` file for reusable exports. A monorepo-wide test-support package is not the default; genuinely application-wide journeys may have root-level support.

This follows the [module/runtime boundaries](../module-and-runtime-architecture.md): capability modules remain runtime-agnostic, server database composition stays runtime-owned, and Electron stays behind host interfaces. Tests do not introduce a client executor or bypass [ADR-0003](0003-defer-optimistic-runtime-preserve-command-seam.md).

## Isolation, authority, and lifetime

Default to fresh migrated PGlite storage per test acquisition, supplied explicitly to the runtime harness rather than chosen implicitly. Construct Users and Workspaces separately; construct memberships from an explicit User and Workspace, with no hidden initial person. Seed real identities, including multiple Workspace Members when testing ownership and shared Users across Workspaces. The runtime harness groups memberships under their Workspace, rejects mismatched groups and conflicting User definitions, and inserts each shared User once. Seeding selects no authority; `harness.as(workspaceMember)` selects it per execution. Collection order is not an authority decision. Actor-bound services capture authority during construction: replacing `WorkspaceActor` on an already-built graph does not rebind its repositories. Rebuild the unbound graph for each actor execution while retaining shared test infrastructure; protect repeated and overlapping requests against authority leakage as required by [ADR-0005](0005-request-scoped-workspace-execution.md).

Allocate mutable fake state during acquisition, not at module load. Record calls when Effects execute, not when operations are constructed. Return observation snapshots rather than mutable backing arrays, preserve configured error identity, and make unconfigured methods fail descriptively instead of returning blanket empty success. Snapshot arrays are shallow: payloads remain immutable, and mutable state captured by caller overrides remains caller-owned.

The resource acquirer owns cleanup, including on setup or assertion failure. Dispose services before deleting their files. RPC harnesses distinguish outer client/discovery lifetime from caller-scoped server lifetime so restart tests can retain the same client. Scope nesting and cancellation remain visible when they are the behavior under test.

Use the installed `@effect/vitest` integration through `vp`, not a custom runner. Test-local provisioning and suite-shared Layers have different semantics: a test-local scope does not reset a service acquired by an enclosing shared Layer. Use TestClock for Effect scheduling and deliberately use live time for native sockets, processes, Promises, and host timers. Synchronize with observable arrivals, `Deferred`, or `Queue`; avoid arbitrary sleeps as readiness or completion proof.

## Fidelity boundaries

| Guarantee | Required boundary |
| --- | --- |
| Pure values, schemas, or isolated policy decisions | Direct assertions; narrow typed substitutes where useful |
| Capability workflows and persisted integrity | Real operations, migrated storage, SQL adapters, and transactions; replace external collaborators |
| Authorization and actor isolation | Real policy/workflow execution with distinct actors, including Members within one Workspace |
| Encoding, authentication, rediscovery, and protocol errors | Real RPC/HTTP composition; controlled capability or provider dependencies |
| Native PostgreSQL pools, locking, and multi-connection races | Targeted native PostgreSQL checks; PGlite alone is insufficient |
| Browser persistence or renderer/preload/main delivery | Real application journeys; adapter tests do not establish native end-to-end behavior |

A Map repository or identity `Transaction.run` stub cannot establish SQL constraints or nested rollback. Keep those guarantees on the actual transaction implementation rather than building a second transaction engine for tests. For provider imports, substitute the external provider boundary while retaining the internal workflow, credential handling where relevant, relationships, and writes.

## Alternatives and consequences

- **Global testing package or all-capabilities test Layer:** rejected as the default because it obscures ownership, widens dependencies, and hides authority and composition. Cross-package helper exports provide reuse without a central framework.
- **Handwritten service mocks everywhere:** retain small local substitutes, but share repeated contract implementations to avoid inconsistent defaults and duplicated bookkeeping.
- **Mock all repositories and transactions:** unsuitable for integrity and authorization integration tests. Fast substitutes remain appropriate for narrower guarantees with their limits made explicit.
- **Suite-shared databases, template restore, or migrated-byte snapshots:** defer until setup cost is measured. Reusing a Layer definition is safe; sharing live state requires an explicit isolation/reset strategy covering SQL and non-SQL resources.
- **Generic fixture DSL, scripted-response framework, or upstream custom runner:** defer until actual consumers demonstrate a need. Typed functions, existing Effect facilities, and the existing runner are sufficient now.

Tests gain less setup and clearer lifetimes, but focused composition remains intentionally visible. Stateful reusable helpers warrant proportionate contract coverage for isolation, laziness, errors, and cleanup. This decision does not require new tests for every small change; the [repository testing policy](../../AGENTS.md#testing-scope) remains authoritative. [The test-support guide](../testing.md) owns current APIs and examples.

## Remaining coverage work

The foundation is implemented; the following are follow-ups, not guarantees supplied by the harness or a mandate to build all infrastructure immediately:

1. Broaden Time Tracking coverage for duplicate active Timers, missing/already-completed targets, invalid intervals, and failed-write preservation. Initial stop/edit/delete ownership and multi-actor isolation tests exist.
2. Verify authorization across point reads and transport as well as lists and writes. The observed completed-entry point-read Workspace-only filter needs its intended visibility policy established and tested; this ADR does not decide that policy or claim it is fixed.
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
