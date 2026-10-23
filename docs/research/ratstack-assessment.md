# Rat Stack assessment for Recount

Date: 2026-10-12. Question: what does [ratstack.sh](https://ratstack.sh/) actually provide, and which mechanisms merit adoption in Recount? This is external evidence and a proposal record, not implementation policy or authorization to change dependencies.

**Recommendation:** keep Recount's current architecture. Preserve cohesive domain operations and independently versioned protocol contracts. Borrow targeted boundary enforcement, private Layer composition, lifecycle modeling where warranted, and safe execution observation. Treat infrastructure composition and execution lifetime as distinct concerns. The architectural comparison below is specifically about code patterns, not product direction.

## Sources and investigation limits

Inspected the live site, its systems pages, and a read-only temporary clone of [joelhooks/rat-stack](https://github.com/joelhooks/rat-stack), pinned at [`4ff1dd01983bce3209e14f49ed9a2205dbf03fad`](https://github.com/joelhooks/rat-stack/commit/4ff1dd01983bce3209e14f49ed9a2205dbf03fad). The commit was made on 2026-10-12 in Amsterdam time. Source links below use that immutable revision. Reading source establishes implemented mechanisms and intended tests; it does not establish that tests pass, deployments are healthy, or security controls resist adversarial exploitation. No dependencies were installed, no upstream tests were executed, and no live writes or deployments were attempted.

Live pages are useful navigation but can lag the code. For example, the database page says auth is used only in the web development server, while current auth documentation and the stack contain a gated private feedback-auth Worker. The homepage still refers to Mischief as an app name; current source puts its Worker in `apps/site`. Use manifests and implementation for concrete decisions. [Database page](https://ratstack.sh/systems/database), [auth page](https://ratstack.sh/systems/auth), [current stack](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/apps/infra/alchemy.run.ts).

## What Rat Stack is

Rat Stack is an opinionated, source-owned application scaffold and teaching/reference repository. Its vision explicitly makes no support or compatibility promise. Its deployed documentation site is itself an application of the patterns. The strongest thesis is that recurring agent mistakes belong in interfaces, compiler checks, lint and CI, with prose explaining the rules. This is useful architectural evidence, not a mature framework adoption mandate. [Vision](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/VISION.md).

The current stack combines Effect 4, Alchemy 2, XState 6 and its Effect bridge, Foldkit for browser UI, Cloudflare Workers, schema-driven operation surfaces, and an extensive lint/tooling fence. The exact root pins include Effect `4.0.0`, TypeScript `7.0.2`, Effect tsgo `0.51.1`, Node `24.18.0` and pnpm `11.3.0`; package manifests pin Alchemy `2.0.0-beta.81`, XState `6.0.0-alpha.65`, `@xstate/effect` `0.1.0-alpha.7`, and Foldkit `0.167.0`. Its auth package pins Better Auth `1.6.2` and Drizzle `1.0.0-rc.5-ab785fc`. Effect 4 is described as stable; Alchemy and XState remain prerelease. [Root manifest](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/package.json), [auth manifest](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/auth/package.json), [web manifest](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/apps/web/package.json), [core manifest](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/core/package.json).

## Contracts, capabilities and projections

A contract declares an operation name, input/output/failure schemas, optional HTTP route and tool annotations. `implement` binds one server-side Effect handler. The projection package builds CLI, HTTP/OpenAPI, MCP, browser RPC and code-mode interfaces. Browser code can build an RPC group from contracts without importing server implementations. This separates shared descriptions from execution and avoids independently hand-writing schemas for each interface. [Contract](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/contract.ts), [RPC group projection](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/to-rpc-group.ts), [projection exports](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/index.ts).

Approval is an actual Effect dependency when `needsApproval: true`: the contract adds `ApprovalDenied`, and `implement` calls the approval service before executing the handler. A `denyAll` layer is available, along with an explicit `allowAll` implementation. Read-only, destructive, idempotent and open-world annotations are metadata exported to tools; declaring an operation read-only does not prove its implementation read-only. [Handler binding](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/implement.ts), [approval service](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/approval.ts), [MCP projection](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/to-toolkit.ts).

The HTTP projection supports route methods/path parameters, schema-derived OpenAPI, request-derived service middleware and denial handling. RPC and MCP projections capture services when their handler layers are built. Consequently Recount must verify actor/session lifetime when adapting this idea: generating a surface is not proof that user-specific dependencies are supplied per request. Nor does Rat Stack demonstrate independently versioned protocols or a second client executor. [HTTP projection](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/to-http-api.ts), [RPC implementation](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/to-rpc.ts).

## The fence: specific mechanisms worth comparing

The lint configuration enforces package/application direction, keeps provider adapters out of core, prevents browser imports of server code, restricts feature components from owning transport, prohibits hand-written surface constructors outside the projection package, and prevents development tools/test identities from entering production. Additional rules flag module-level mutable state, shared pending caches, unobserved actors and mishandled acquire/release construction. These are executable policies, with targeted fixture suites. [Lint configuration](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/oxlint.config.ts), [boundary rules](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/scripts/oxlint-plugin-boundaries.ts), [pattern rules](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/scripts/oxlint-plugin-patterns.ts).

The rule limits are unusually candid: literal import sources and stable lexical aliases are covered, but package conditions/custom aliases, dynamic specifiers, cross-file re-exports and whole-program reachability are not fully resolved. Its path normalizer is specific to Rat Stack and explicitly should not be copied as a package resolver. For Recount, copy the policy and focused visitor techniques only after mapping actual packages/exports. An import-graph check or production bundle assertion should cover requirements syntax rules cannot establish. [Rule limits](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/.brain/resources/lint-rule-limits.svx).

The no-comments rule is a house style, not a requirement for Effect correctness. The source itself permits safety comments and audited escape directives. The live debt ledger reports 269 directives (109 Effect diagnostics, 156 Oxlint and 4 TypeScript), excluding its vendored anti-slop code. The relevant lesson is owning documented exceptions, rather than adopting a purity claim literally. [Debt ledger](https://ratstack.sh/debt.md), [no-comments rule](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/scripts/oxlint-plugin-no-comments.ts).

CI performs frozen dependency installation, fetches pinned code-snippet source objects, and runs checks/tests/build. The scaffold adds commit and agent harness hooks that reject `--no-verify`. These controls reinforce policy, but remain bypassable by an actor with write access to their configuration; they are not a security sandbox. [CI](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/.github/workflows/ci.yml), [command policy](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/scripts/vcs-command-policy.js).

## Development recording and replay

`CallWatch` and `ActorWatch` default to no-ops. A development recording layer captures capability input, output/failure/defect, optional impersonated identity, start time and elapsed duration. Call history is an in-memory ring with default capacity 500. This is useful for asking what the application just did through an agent, without shipping the recorder in production. [Call watcher](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/call-watch.ts), [call log](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/devtools/src/call-log.ts), [ring](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/devtools/src/ring.ts).

Replay means executing the recorded input again with the recorded identity, through the current handler and schema, then comparing results. It does not restore database state, clock, randomness, external responses or a historical code version. Dispatch does not refuse operations based on read-only/destructive annotations; `rat_replay_call` is marked destructive but has no `needsApproval` flag itself. The underlying capability's approval gate still applies. This is live re-execution, not deterministic event replay or a reconciliation engine. [Devtools implementation](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/devtools/src/devtools.ts), [devtools contracts](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/devtools/src/contracts.ts).

The recorder serializes full payloads and provides no general redaction/consent policy. Defects use a pretty-printed cause. Its devtools permit identity injection; the boundary rule explicitly warns that `rat_call` and test-person tools bypass per-request auth. Recount's potentially sensitive screen/activity data makes wholesale adoption inappropriate: a bounded development recorder should select safe fields, avoid real production identities, and restrict mutation replay to disposable data or explicit policy. This recommendation is an inference from the inspected recorder and boundary code, not a claim of a demonstrated exploit.

The production-bundle test examines source maps and emitted strings, and has a development-build positive control proving that the detector can see the prohibited tools. That test structure is a concrete reusable idea. [Production bundle proof](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/apps/web/test/production-bundle.test.ts).

## Persistence, auth and infrastructure

The persistent `RunLog` is separate from development payload recording. It stores person, capability, time, outcome and failure tag, validates limits 1–100, and supports D1 and Hyperdrive Postgres behind a service. It is not an event-sourcing log: it contains no command payload, aggregate version, causal sequence or replay state. Its local storage tests use SQLite and PGlite; its vision leaves per-PR deployed-resource validation as future work. [Model](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/database/src/model.ts), [RunLog](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/database/src/run-log.ts), [storage tests](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/database/test/run-log.test.ts).

Auth selects a Better Auth Alchemy adapter from the database vendor. RPC session middleware decodes the person ID and injects `CurrentPerson`; this is authentication, not a complete workspace authorization model. The feedback-auth Worker is gated, has no public route, and keeps the sign-in session separate from the agent's feedback-only credential. Rat Stack does not establish Recount's workspace/recipient/desktop authority model. [Auth composition](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/auth/src/auth.ts), [session middleware](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/auth/src/current-person-middleware.ts), [private Worker](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/apps/site/src/auth/private-worker.ts).

“Cartridges” place one service's implementation and required Alchemy resources together. This is attractive at infrastructure composition: removing a package should leave unrelated capabilities intact. The actual database cartridge still requires a `DatabaseVendor` resource choice supplied to it, and the hosted agent interfaces are not yet extracted into a reusable cartridge. The vision also acknowledges that binding-removal type errors and pure stack-import behavior are not fully proven; existing reader-binding tests establish a narrower declaration property. [Database vendor](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/database/src/vendor.ts), [reader-binding test](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/apps/infra/test/reader-binding.test.ts), [vision](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/VISION.md).

## Agent execution and deployment proof

Hosted code mode runs in a fresh Cloudflare Dynamic Worker with outbound access disabled via `globalOutbound: null`; local Node code mode uses a subprocess under Node's permission model. These are distinct isolation environments. The README explicitly warns that the Node permission model allows network egress. Do not infer hosted isolation guarantees from a shared tool interface. Both paths expose schemas and quotas around admitted calls, with execution diagnostics represented as data. Public code mode is an additional security/product surface, not a prerequisite for MCP support. [Worker loader](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/apps/site/src/sandbox-worker-loader.ts), [Node sandbox](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/sandbox-subprocess.ts), [README](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/README.md).

Deployment is more developed than an `alchemy deploy` wrapper. A plan classifier rejects unknown/duplicate rows, destructive changes without owner sign-off, and non-update/non-noop actions absent an explicit allowlist. The runner exposes preflight, plan, apply and checks, carries typed outcomes, records receipts, checks actual Worker versions and content generations, and includes a rollback path. The useful mechanism for Recount is evidence tied to a particular apply, with unknown/partial failure states represented deliberately. Rat Stack's exact smoke checks are site-specific and include an external agent-readiness scanner, so should not be copied wholesale. [Plan policy](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/deploy/src/plan.ts), [runner port](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/deploy/src/deploy-runner.ts), [apply/readback implementation](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/deploy/src/local.ts), [live checks](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/deploy/src/checks.ts).

Typed feature flags have owners/removal dates, stable subject rollouts, controlled writes and a build-time expiry check. The general lesson is to give temporary mechanisms an owner and deletion condition; this does not by itself justify adding a feature-flag subsystem to Recount. [Flags manifest](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/flags/package.json), [expiry policy](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/flags/src/expiry.ts).

## License and adoption boundaries

The root repository is MIT, copyright Joel Hooks 2026. Borrowed code has a provenance register, including vendored MIT anti-slop and upstream-inspired code. That register also records an upstream template with no license file/manifest license at the cited revision, relying on permission communicated through the author. For literal copying, preserve applicable notices and verify the exact files and provenance; the root license is not a substitute for checking embedded upstream material. [License](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/LICENSE), [provenance](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/PROVENANCE.md).

Nothing investigated changes Recount's Screenpipe boundary. No copying/upgrading of Screenpipe is involved or warranted. Rat Stack's recommendation to mirror pinned upstream libraries should only be considered within Recount's existing licensing constraints.

## Architectural recommendation for Recount

This section assesses code patterns and general architecture, not product direction. It is a proposal based on the current working tree, including existing uncommitted changes. The question is which mechanisms improve ownership, dependency direction, composition, lifetime, and correctness without adding forwarding layers or weakening the future runtime seam.

### 1. Keep cohesive operation services; use contract-bound actions at entry points

Ratstack's capability is a single named action. Its generic capability package owns contract metadata, handler binding, approval, and projections; core composes those into exposed actions. Recount's capability module owns a domain area, usually with several related operations. These are different levels of abstraction.

[ProjectOperations](../../packages/domain/src/project/project-operations.ts) is a stronger fit for Recount's business behavior than a separate framework action for every internal call: it owns create/update/delete, reference checks, and atomic scope. Integration-derived creation can call the same operation without inventing a Command. [ADR-0008](../adr/0008-authoritative-capability-operations.md) explicitly removed forwarding-only command-handler layers.

Preserve the flow:

```text
Versioned transport input
  → trusted actor binding + Command materialization
  → cohesive domain operation
  → narrow command-side ports + Transaction
  → runtime adapters
```

Ratstack's contract/action wrapper can inspire a transport binding abstraction if repeated interface assembly becomes material. Put that at the protocol/backend edge. Do not turn every domain function into a projected action, make domain modules import protocol, or reintroduce an operation-forwarding command-handler layer. A transport action can delegate to an operation; the action does not become its domain owner.

### 2. Keep domain, Command, and wire schemas distinct when their meanings differ

The valuable pattern is deriving representations from an owned contract, not insisting that every representation shares one schema.

Recount's [Time Tracking protocol](../../packages/protocol/src/rpc/v1/time-tracking.ts) permits optional transport fields and exposes safe error variants. Its [handler](../../apps/api/src/rpc/time-tracking.ts) materializes defaults/IDs once, adapts canonical values, and maps domain/infrastructure errors. The [operations](../../packages/domain/src/time-tracking/time-tracking-operations.ts) derive membership from a trusted actor and accept stronger canonical inputs. That boundary is useful design, even when fields overlap.

Keep canonical leaf schemas shared where semantics agree. Generate descriptions/projections from a versioned wire contract if useful, but preserve intentional transport/domain adaptation. Ratstack's homogeneous registry centralizes type erasure and assertions; this is a legitimate boundary technique, not a reason to replace explicit typed handlers with a registry now.

### 3. Use Layers to encapsulate adapters; distinguish assembly from ownership and lifetime

Ratstack's [subscriber-delivery composition](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/subscriber-delivery/src/delivery.ts) exposes a configured Layer while privately providing its HTTP client and provider dependencies. That is a useful pattern: callers choose an implementation without rebuilding its internal graph.

Recount already does this through service-local implementations and runtime composition. [WorkspaceExecutionLayer](../../packages/runtime-server/src/execution/workspace-execution-layer.ts) provides repositories to operations and exposes the graph needed by callers. Keep narrow public services and private adapter composition. If this root grows difficult to understand, introduce capability-specific runtime composition Layers that expose the required services; do not add a second service merely to forward an existing one or move policy into the composition root.

The crucial invariant is **what a constructed service captures, and how long that captured value stays valid**. Ratstack's [RPC projection](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/to-rpc.ts) captures an Effect context when handlers are built and provides it when calls execute. That suits dependencies valid for that handler lifetime. It must not accidentally freeze request-specific authority into a global server graph.

Preserve Recount's explicit lifetimes:

- Bun server infrastructure lives with the application.
- Worker infrastructure lives with the invocation, including streamed-body cleanup.
- WorkspaceActor-bound services are constructed for each request through [withWorkspaceExecution](../../apps/api/src/rpc/with-workspace-execution.ts), with fresh Layer memoization.
- Desktop recorder resources live with the recorder; an inference request has its own bounded lifetime.

A supplied Layer proves service availability. It does not establish correct authority, scope, or cleanup by itself. Test those properties at the composition boundary rather than assuming inferred requirements prove them.

### 4. Keep cloud-bearing Layers outside the runtime-agnostic core

Ratstack's infrastructure-bearing packages offer a useful deployment composition pattern: an implementation can own the resources needed to run it. Recount already declares resources through [Alchemy](../../alchemy.run.ts) and [PlanetScale/Hyperdrive composition](../../deployment/database.ts).

Apply resource ownership at infrastructure/runtime adapter boundaries. Capability modules should remain unaware of Alchemy, Cloudflare bindings, SQL drivers, and Electron, so the same operation can later execute through another runtime's ports. A package that supplies an implementation and its cloud resources is a deployable adapter package, not automatically a runtime-agnostic domain capability.

Also distinguish interchangeable interfaces from interchangeable guarantees. Ratstack's two RunLog vendors demonstrate swapping a small storage API; that does not establish equivalent transaction, locking, foreign-key, or migration semantics for Recount's domain writes. Preserve the [Transaction contract](../architecture.md) and its nested rollback guarantees rather than infer equivalence from matching method names. Its cartridge/removal ideal is valuable for independent adapters; interacting domain capabilities naturally have explicit dependencies and cannot all be independently removable.

### 5. Model genuine lifecycles explicitly; keep ordinary workflows as Effects

Ratstack uses XState to name states/transitions and Effect actors to own work. Its [inspection machine](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/core/src/inspect-machine.ts) creates an actor, observes it, joins its terminal outcome, and scopes its lifetime. That makes terminal outcomes and cleanup explicit, but it also surrounds one file read with a state-machine/actor abstraction.

For Recount, sequential validation/load/write transactions should remain ordinary `Effect.gen` operations. An actor per command would add a second execution model with little demonstrated value. A lifecycle model is more relevant to the [recorder](../../apps/desktop/src/main/recorder/recorder.ts): user intent, sleep/lock state, collector startup/failure, retry fibers, and shutdown interact over time.

A future recorder refactor should first identify valid states, transitions, cancellation, retry eligibility, and the single serialization owner. Keep independent facts such as capture intent and power state independent; forcing them into one flattened enum can create a needless Cartesian product. Use an explicit transition function or tagged runtime states with existing Effect first. Evaluate XState only if parallel/hierarchical transitions or actor coordination make the model materially clearer. Changing representation must preserve the saved intent/history distinction and ownership established in ADR-0007.

Likewise an in-process machine is not a durable workflow engine. SQL atomicity, crash recovery, idempotency, ambiguous remote outcomes, and external side effects still require explicit semantics. This investigation supplies no reason to add event sourcing, sagas, a client queue, or prediction outside [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md).

### 6. Treat observation and error handling as boundary policies

Ratstack's default-noop CallWatch is an interesting optional execution hook: observation can be supplied by composition without forcing recording into every handler. Recount already uses `Effect.fn` and [ErrorReporter](../../apps/api/src/error-reporter.ts). Add a small observer only if structured spans cannot answer the required execution question. Prefer runtime/entry-point integration so domain services do not need a dependency on a transport/devtools framework.

A notable source nuance: [joinInterest](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/core/src/join-interest.ts) explicitly substitutes a masking CallWatch, preserves the real result separately, and refuses replay of masked input. Thus the generic recorder lacks an automatic redaction policy, but individual actions can supply one. Borrow the principle that the owner defines what can be observed. Recount should normally observe names, timings, correlation, and safe outcome tags, while keeping raw evidence and credentials out of generic logs.

Do not equate observation with audit or deterministic replay. Re-execution against current storage is a new operation; it must still follow current policy and cannot reproduce external effects safely by assumption.

Error policy is also contextual. Ratstack's [intake workflow](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/core/src/join-intake.ts) catches every cause and returns a generic answer. That is a specific public-response policy, not a general pattern for domain operations. Preserve typed expected failures and defect reporting in Recount; safe outward errors should not silently erase internal failures.

### 7. Turn these boundaries into executable rules and focused integration evidence

Recount already has a substantial [lint configuration](../../tools/oxlint/config.ts), [custom lint rules](../../tools/oxlint/recount/rules), and service-substitution tests. The largest architectural gap is that some important dependency rules remain conventions. Implement Recount-specific checks for runtime-agnostic modules, browser-safe code, public cross-capability imports, and desktop application/recorder/shared dependency direction. Support actual aliases and relative paths; supplement syntax checks where transitive reachability matters.

Ratstack's production-bundle exclusion test has a positive control proving prohibited development code is detectable. That is a useful testing pattern for architectural absence claims. Its deployment incident also illustrates that deploy-time composition and Worker runtime initialization need different checks. Verification should exercise the real execution boundary, not just prove a Layer can be assembled with fakes.

## Recommended architectural direction

### Focused ports-and-adapters comparison

Follow-up question, 2026-10-12: how does Recount compare specifically with Rat Stack's hexagonal architecture guidance? The pinned [hexagonal architecture article](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/.brain/resources/lore/hexagonal-architecture.svx) makes the inside/outside dependency boundary central, without prescribing folder names or requiring every aspect of a particular architecture. It uses application-job `Context.Service` ports, Layer-supplied implementations, external adapter composition, and test replacements. Its generated interface projections are a house convention beyond that basic boundary.

Recount already implements that pattern on its shared write path:

| Hexagonal responsibility | Recount implementation | Assessment |
| --- | --- | --- |
| Driving adapter | [Time Tracking RPC](../../apps/api/src/rpc/time-tracking.ts) decodes/materializes intent and maps outward errors | Transport adapts into the application interface. |
| Application interface and workflow | [TimeTrackingOperations](../../packages/domain/src/time-tracking/time-tracking-operations.ts) owns authorization, reference checks, and atomic writes | This service is the incoming application boundary; an additional forwarding handler is unnecessary. |
| Driven ports | [TimeEntryRepository](../../packages/domain/src/time-tracking/time-entry-repository.ts) and [Transaction](../../packages/kernel/src/transaction.ts) | Core-owned contracts hide implementation technology. |
| Concrete adapter | [SQL Time Entry repository](../../packages/runtime-server/src/capabilities/time-tracking/time-entry-repository.pg.ts) | SQL, Drizzle, Workspace predicates, and database error translation stay outside modules. |
| Composition root | [WorkspaceExecutionLayer](../../packages/runtime-server/src/execution/workspace-execution-layer.ts) | Supplies repository implementations without moving shared policy into wiring. |
| Host capability boundary | [AppHost](../../packages/app-ui/src/host/app-host.tsx) | Applies the same principle to shared UI and host-specific capabilities; this is separate from a client command executor. |

Three differences qualify the alignment. First, [TimeTrackingQueries](../../packages/runtime-server/src/capabilities/time-tracking/time-tracking-queries.ts) combines a caller-facing read service with SQL execution in the server runtime. Recount applies its reusable core seam to writes and deliberately keeps read models runtime-owned; it does not claim a database-independent read application. Second, server-only invitation and integration workflows also remain in runtime-server, so that package contains application behavior as well as adapters. Third, separate protocol contracts intentionally preserve wire semantics and versioning rather than projecting every surface from one application contract.

The Time Entry port is technology-independent but persistence-shaped: it exposes `TimeEntryRow`, `findByIdForUpdate`, and row conversion inside operations. These are not direct SQL dependencies. They do make a future adapter satisfy a storage representation and protected-read behavior. Consider domain entities and behavior-named methods only if that boundary becomes awkward for a real second adapter; moving methods or renaming them without preserving concurrency guarantees would not improve the architecture.

The strongest incremental proposal remains executable boundary enforcement. Rat Stack's article identifies `no-core-adapters` and tested forbidden imports; Recount's architecture guide explicitly says some public-entry-point rules remain authoring conventions. Existing Time Tracking tests exercise real adapters through PGlite, and invitation tests substitute Mailer. This is useful integration evidence, but is not a demonstrated database-free execution suite for shared operations or a shipped client runtime. Neither gap warrants a blanket rewrite or extra tests for every operation.

This comparison inspected source and test definitions, not test execution. It adds evidence and proposals; it changes no accepted architecture or implementation.

| Pattern | Recount judgment |
| --- | --- |
| Cohesive domain operation service | Preserve; it keeps policy and atomic behavior behind one owning interface. |
| One schema across domain and every transport | Avoid forced unification; derive each surface from its appropriate owned contract. |
| Private adapter Layer composition | Continue; simplify large roots through real composition modules when needed. |
| Captured Effect context | Keep only within its valid lifetime; preserve per-request actor binding. |
| Infrastructure-bearing Layer | Useful at runtime/deployment edges; keep out of domain modules. |
| Explicit lifecycle state model | Useful for long-lived coordination; unnecessary for most transactional commands. |
| Cross-cutting observer | Optional boundary mechanism with owner-defined safe fields; not a replay/audit guarantee. |
| Architecture fence | Strongest incremental addition: enforce Recount's existing design. |

The resulting recommendation is evolutionary: keep Recount's operation/port/runtime architecture, strengthen enforcement and lifetime verification, and adopt small composition or lifecycle patterns only where they hide real complexity. Ratstack does not establish that a universal capability registry, actor-per-action model, generic vendor abstraction, or cloud-coupled domain core would improve Recount.
