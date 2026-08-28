# Shared Domain Modules and Optimistic Runtimes

## Status

Accepted direction for the shared domain architecture. There is no checked-in or active client runtime. Command schemas, command Facades, and repository ports preserve a future prediction seam, but current UI and desktop work use the authoritative server. Durable queueing, synchronization, delivery, reconciliation, and restart recovery are deferred.

**Superseded in part by ADR-0003** (Materialize commands at the transport boundary). Modules export direct named Command schemas, not `Input` schemas or one-property operation wrappers. Protocol callers map payloads to one materialized Command with `Command.makeEffect`. **Also superseded in part by ADR-0004** (Command-side repositories and runtime-owned reads): capability repository ports are command-side only, caller-facing reads live in runtime layers (`<domain>-queries.ts` on the server), and forwarding-only Facades are deleted. **ADR-0005** removes the experimental client runtime and supersedes this document's canonical command-module `make` construction rule. Its re-entry conditions govern all future optimistic-runtime work.

## Decision Summary

Recount uses a Functional Core / Imperative Shell architecture organized with Ports and Adapters.

The shared core consists of coarse, environment-agnostic capability packages. Each capability exposes direct named Command schemas and, where workflows are shared, one Effect command module. Named capability errors remain directly reusable. The yielded module instance hides private lifecycle decisions and operation-specific repository workflows behind an explicit interface. Malformed boundary data fails separately with Effect's `SchemaError`. A command module exposes one `layer` construction interface; callers provide the narrow repository adapter through that Layer, then yield the module from Effect context. Internal decision seams stay private unless multiple callers genuinely need them.

The future client and current server are different imperative shells:

- The client decodes its own caller payload, constructs one stable Command, queues that materialized intent, predicts by replaying pending Commands against local facts, delivers in order, and reconciles with the response.
- The server authenticates in protocol adapters, then transport-neutral application flows authorize, load authoritative facts, re-evaluate commands, persist transactionally, and coordinate side effects.
- The server is authoritative even when both runtimes execute the same operation workflow.
- A shared operation may declare a narrow persistence seam when local and authoritative adapters satisfy the same replica-relative laws.
- Optimistic prediction, authoritative settlement, delivery, reconciliation, authorization, and side effects remain runtime-specific.

This adopts a pragmatic CQRS separation between command workflows and user-facing queries. It does not require separate databases, duplicate persistence models, a command bus, Event Sourcing, or the formal Decider pattern.

## Critique Of The Original Direction

The proposed distinction between business decision and runtime execution is the right primary seam.

The strongest parts are:

- Shared business workflows can be tested through in-memory persistence adapters.
- Client prediction and server authority remain explicit outside the shared persistence seam.
- Stable client-generated IDs and caller-intent timestamps preserve command intent across delayed delivery; execution timestamps are derived by the runtime that owns the resulting fact.
- Effect error channels and schemas give operations a precise, serializable interface.
- Context services and Layers provide the application's capability vocabulary, dependency graph, construction, resources, state, and lifecycle. A service may intentionally have one canonical implementation; alternative implementations are optional.

The important corrections are:

- Do not call every Effect-returning function a service.
- Share only operation-specific repository ports whose behavioral laws both adapters satisfy.
- Do not make one generic changeset, Unit of Work, mediator, or command bus.
- Do not call insert/update/delete write plans domain events.
- Do not assume that shared logic makes client and server outcomes identical. Their facts can differ.
- Do not hide server-only side-effect instructions in shared decision results.
- Do not use "replay" without saying whether it means delivery retry, optimistic rebase, or authoritative re-evaluation.

The deleted client runtime does not model the future implementation. A future client may apply predictions, deliver Commands, and reconcile authoritative results only after ADR-0005's read, delivery, reconciliation, and durable-queue decisions are explicit. Durable queueing, offline replay, restart recovery, and a full optimistic rebase engine remain future features.

## Zero As An Architectural Reference

Rocicorp Zero is a reference for the asymmetric execution model, not a framework surface to reproduce. Zero runs a named mutator immediately against local facts and later runs shared or overridden behavior against authoritative facts in a server transaction. Recount adopts immediate prediction, ordered authoritative delivery, shared command workflows, stable command intent, and explicit server wrappers. See the [focused source analysis](research/rocicorp-zero-architecture.md) and Zero's [Mutators architecture](https://zero.rocicorp.dev/docs/mutators#architecture).

Recount deliberately does not copy Zero's generic mutator registry, schema-wide Transaction interface, environment branches, rebase protocol, or mutation receipt machinery. Those interfaces earn their complexity by implementing Zero's wire dispatch and synchronization engine. Recount's smaller interface is the capability-specific `ProjectCommands` Facade over `ProjectRepository`; a generic command registry becomes justified only when a real durable queue or union-oriented transport needs one.

## Canonical Terminology

**Functional Core**: Environment-agnostic schemas, command constructors, operation workflows, internal decisions, and apply functions.

**Imperative Shell**: Runtime code that performs authentication, authorization, persistence, synchronization, transactions, and side effects.

**Command Module**: A capability-level Effect module with an explicit interface of precisely typed operation methods. Its canonical constructor captures the repository port and directly implements shared workflows. Direct schemas such as `CreateProjectCommand` expose stable intent independently of service construction. Project's command module is `ProjectCommands`.

**Context Service**: A named capability in the Effect dependency graph. It may be an architectural and organizational module with one canonical implementation. Do not require multiple Layers merely to justify the service; require real variation before introducing a separate port-and-adapters seam.

**Caller Payload**: A protocol- or runtime-owned schema for untrusted caller data. It may omit values that Command construction generates or normalizes. Capability modules do not export a universal payload or `Input` schema.

**Command**: Stable transportable business intent. Retry-sensitive IDs, timestamps, and normalized defaults that are part of caller intent are required in its Type. Facts created by execution are not caller-controlled command fields. The same command shape may be persisted by a future durable queue.

**Repository Port**: The narrow reads and writes one capability command workflow needs from a persistence adapter. Reads needed to decide a transition or enforce an invariant belong here. In Effect code this is a `Context.Service` such as `ProjectRepository`. This is the Repository pattern used as a hexagonal port, not a generic repository base class or user-facing query API.

**Query Service**: A read-only interface optimized for browsing, searching, reporting, or projection-shaped UI data. It may use a different model or adapter from the command-side repository, but CQRS does not require it to use a separate database.

**Transition**: Deterministic lifecycle rule for one entity or aggregate. A transition accepts explicit current facts and requested intent, then returns a validated entity or accepted patch. Transitions contain no repository, transport, authorization, transaction, or clock access.

**Internal Decision**: Deterministic command implementation that returns an accepted value or a typed domain error using explicit facts. Decisions stay private inside the deep command module and are tested through its interface unless another caller proves that a separate seam is real.

**Accepted Patch**: The exact domain-approved fields a runtime may persist. It contains requested or derived fields, never unrelated snapshot fields.

**Domain Error**: An expected, tagged business failure returned by command execution. Malformed input is a boundary `SchemaError`, not a domain-specific validation error.

**Validation placement**: Decode unknown payloads and persisted rows through schemas, producing `SchemaError`. Keep complete, context-free entity invariants in checked entity schemas. When a materialized command can produce an invalid complete entity and callers need recovery semantics, the entity also exposes one smart constructor that returns a tagged domain error. Command workflows own rules requiring current facts, scope, or another capability. Protocol adapters project domain errors onto versioned wire errors. Do not add a generic validation framework: the entity and command module are the seams.

**Application Operation**: A transport-neutral server module immediately below protocol adapters. It owns use-case authorization, transaction boundaries, and cross-capability orchestration while invoking shared capability behavior and persistence adapters. Project's initial operation family is the write-focused `ProjectsOperations`; the synchronized read path remains separate until its sync-engine design is settled.

**Protocol Handler**: An HTTP, RPC, or CLI adapter that extracts protocol input, invokes one mutation or query method, and encodes its typed result. Protocol handlers do not own application policy.

**Optimistic Prediction**: A provisional client decision based on local facts.

**Authoritative Re-evaluation**: The server running the same decision against trusted current facts.

**Delivery Retry**: Sending the same stable Command again after an ambiguous transport failure. Persisted retries are deferred.

**Optimistic Rebase**: Replaying pending materialized Commands over a newer authoritative base through the shared command workflow.

**Reconciliation**: Replacing, confirming, or correcting optimistic state using authoritative outcomes.

Avoid these labels for the architecture:

- Decider pattern: the formal pattern returns domain events and pairs `decide` with `evolve`.
- Decision Model: commonly refers to Decision Model and Notation (DMN).
- Full CQRS: use the narrower claim above unless separate command and query models actually exist.
- Event Sourcing: Recount does not reconstruct state from a stored event history.
- State machine: use only for a model with explicit states and transition semantics.

## Capability Boundaries

Shared packages represent coarse business capabilities, not entities.

- `WorkspaceManagement` owns Workspace and Workspace Member behavior.
- `Project` owns permanent Project classifications, metadata correction, and classification defaults.
- `TimeTracking` owns Timer and Time Entry behavior.
- `TimeTracking` / `time-tracking` is the capability name in module interfaces, operation modules, and protocol procedure namespaces. `TimeRecord` names the persisted union of Timer and Time Entry and its shared database table; it is not a capability or route namespace.
- `Identity` owns User, Session, and authentication-identity domain behavior.
- `Planning` should not exist until Recount has actual planning concepts such as tasks, estimates, milestones, or planned deliverables.

Project is not owned by TimeTracking. A Time Record may be assigned to a Project, but Project metadata, billability defaults, and future reporting/billing concerns need their own module interface. TimeTracking does not own Project writes.

Capability modules may depend on other capability modules' published contracts — named errors, entities, and command interfaces — provided the module dependency graph stays acyclic. Shared primitives belong in `@recount/kernel`, not sideways between modules. Cross-capability orchestration (workflows coordinating several capabilities) is composed in runtimes' operation families, not inside a capability module. If a concrete cross-capability business decision must be predicted by the client and enforced by the server, extract that one deterministic workflow when it appears rather than creating a speculative shared orchestration tier.

## Package Structure

```text
packages/
  kernel/
    src/
      ids.ts
      primitives.ts
      entity-schema.ts

  rpc/
    src/
      v1/
        index.ts
        errors.ts
        projects.ts
        time-tracking.ts

  modules/
    workspace-management/
      src/
        index.ts
        workspace.ts
        workspace-member.ts
        create-workspace.ts
        update-workspace.ts

    project/
      src/
        index.ts
        project.ts
        project-commands.ts
        project-repository.service.ts

    time-tracking/
      src/
        index.ts
        time-record.ts
        start-timer.ts
        stop-timer.ts

    identity/
      src/
        index.ts
        user.ts
        session.ts

  runtime-server/
    src/
      operations/
        projects.ts
        time-tracking.ts
      project/
        project-queries.ts
        project-repository.ts
      time-tracking/
        time-tracking-server-runtime.ts
        time-tracking-repository.ts
      workspace-management/
      identity/
      outbox/

  db/
    src/
      client.ts
      schema/

  interface/
```

`@recount/kernel` is the low-level module for stable identifiers, primitives, schema machinery, and generic repository failures. It contains no workflows, runtime contexts, transport contracts, or adapters.

`@recount/protocol` owns browser-safe execution contexts and versioned transport contracts. Its RPC contracts live at `@recount/protocol/rpc/v1` and describe caller intent, wire outcomes, and required middleware. Workspace-scoped mutation payloads contain only operation intent. The backend RPC adapter reads the explicit, untrusted Workspace selector from request metadata and implements the shared middleware contracts. Workspace membership resolution remains behind the runtime-server seam.

RPC groups are the caller-facing interface. Individual RPC values, payload schemas, and response schemas remain private to their group module unless a caller has a concrete need for them. Versioned wire errors expose their tag and only recovery-relevant data; they do not echo Workspace, Project, or Time Record identifiers already supplied by the caller. Internal errors retain richer diagnostic context until the backend adapter projects them onto this smaller wire vocabulary.

Do not create packages per operation, repository, adapter, or storage table. A package must present a deep module interface that callers can understand without learning its internal operation files.

## Effect Design Rules

Use a direct function by default.

Use `Effect.fn` when a reusable application operation performs effectful composition, has typed failure, or benefits from a named trace boundary.

Use direct functions returning `Effect.gen` for shared workflows. Reach for `Effect.fn` only when a reusable application operation benefits from an explicit named trace boundary.

Use `Context.Service` when there is a capability supplied by the environment, owned state, a replaceable implementation, resource lifecycle, or runtime coordination.

Use `Layer` to construct, acquire, compose, scope, and replace runtime services.

Typical direct functions are:

- State transition rules
- Patch validation and normalization
- Permission policies based only on explicit facts
- Command decision functions
- Apply functions and projections

Typical Context services are:

- Server repositories and external adapters
- Authorization and authenticated request scope
- Transport client
- Database and transaction runner
- Mail, billing, webhook, and integration adapters
- Outbox worker
- Stateful runtime modules

Effect's `Clock` remains useful through dependency injection and `TestClock`. Protocol command materialization reads it when time is part of caller intent; a future runtime may do so only after ADR-0005's re-entry conditions are decided. Command execution reads it only when time describes that execution. Classify the meaning first rather than putting every timestamp on the Command.

## Server operation modules

Application callers use semantic methods on server operation modules:

```ts
interface ProjectOperations {
  readonly createProject: (
    command: CreateProjectCommand
  ) => Effect.Effect<Project, ProjectAlreadyExistsError | ServerError>;
  readonly updateProject: (
    command: UpdateProjectCommand
  ) => Effect.Effect<Project, ProjectNotFoundError | ServerError>;
}
```

```ts
interface TimeTrackingOperations {
  readonly startTimer: (
    command: StartTimerCommand
  ) => Effect.Effect<Timer, TimerAlreadyRunningError | ServerError>;
  readonly stopTimer: (
    command: StopTimerCommand
  ) => Effect.Effect<TimeEntry, InvalidTimeEntryIntervalError | ServerError>;
}
```

Server success means the Command was authoritatively accepted and committed.

Transport keeps one explicit method per capability Command. The backend RPC adapter normalizes a per-request header into one explicit, untrusted `WorkspaceId` selector. Protocol-specific middleware authenticates the Session and provides `SessionContext`, then resolves that User's Workspace Member and provides the trusted request-start snapshot as `WorkspaceContext`. Execution middleware derives `WorkspaceActor` and locally provides the Workspace-bound graph that invokes `ProjectOperations`. Workspace-scoped RPC payloads encode materialized Commands but no duplicate `workspaceId`. A handler materializes the protocol payload, passes the Command to the operation, and projects typed errors. The operation reads the trusted actor, requires its named static permission when applicable, and opens the authoritative transaction before invoking `ProjectCommands`. A cross-cutting operation requires every needed permission before its transaction; authorization joins the transaction only when the required permission itself depends on mutable transactional state. There is no capability-wide Command union because no generic dispatcher consumes one. Project reads are deliberately excluded until a future synchronization read path is designed.

Use one method per semantic operation. Do not create methods per field, a public generic command dispatcher, or a global mediator. `updateProject({ patch })` is one operation; `renameProject` and `changeProjectBillability` are not separate methods unless their behavior, authorization, or consequences become genuinely different.

## Command Module Convention

Use one exported Effect command module per capability when present and future runtimes must share its decisions. Export each stable intent as a direct named schema such as `CreateProjectCommand`; do not add a one-property `{ Command }` wrapper or a module-level `Input`. Use capability error classes directly. Declare the yielded module interface explicitly so implementation edits cannot silently redefine it. Expose one `layer` that yields the repository adapter and constructs the semantic methods. Callers provide an adapter through that Layer and yield the command module from Effect context. Do not expose a separate `make` constructor or introduce a generic operation factory merely to enforce uniform syntax.

For Project, the intended mental model is:

- `project.ts`: the explicit `Project` entity schema, `ProjectPatch`, and pure transitions.
- `project-errors.ts`: capability-wide semantic errors shared by operations and repository adapters.
- `project-commands.ts`: direct Command schemas, the explicit `ProjectCommandsShape`, and one `ProjectCommands` implementation over the repository.
- `project-repository.ts`: the directly exported, Workspace-bound command-side repository port.

```ts
// project-commands.ts
export const CreateProjectCommand = Schema.Struct({
  id: GeneratedProjectId,
  name: Project.fields.name,
  isBillable: DefaultProjectBillability,
});
export type CreateProjectCommand = typeof CreateProjectCommand.Type;

export const UpdateProjectCommand = Schema.Struct({
  projectId: ProjectId,
  patch: ProjectPatch,
});
export type UpdateProjectCommand = typeof UpdateProjectCommand.Type;

interface ProjectCommandsShape {
  readonly create: (params: {
    readonly scope: ProjectScope;
    readonly command: CreateProjectCommand;
  }) => ProjectWrite<ProjectAlreadyExistsError>;
  // update
}

export class ProjectCommands extends Context.Service<
  ProjectCommands,
  ProjectCommandsShape
>()("@recount/project/ProjectCommands") {
  static readonly layer = Layer.effect(
    ProjectCommands,
    Effect.gen(function* () {
      const repository = yield* ProjectRepository;
      return ProjectCommands.of({
        create: ({ scope, command }) =>
          repository.insert({
            scope,
            project: Project.make({
              ...command,
              workspaceId: scope.workspaceId,
            }),
          }),
        // update loads current facts, applies ProjectPatch, and persists Project
      });
    })
  );
}
```

A protocol or future client runtime decodes its own caller payload, then calls `CreateProjectCommand.makeEffect(payload)`. The Command owns constructor defaults for generated identity and normalized values such as billability. Constructor defaults apply only during construction, so `Schema.decodeUnknownEffect(CreateProjectCommand)` requires the materialized fields and cannot resample intent. Semantic execution failures use named capability error classes directly. Normal execution yields `ProjectCommands` and calls `commands.create({ scope, command })`. Prediction and transport receive the same materialized Command. Add a custom preparation function, generic dispatcher, or Command union only when a concrete consumer proves it necessary.

The server does not mirror the client Runtime. `ProjectsOperations` is one coherent transport-neutral operation family for Project mutations. It yields the request-scoped `WorkspaceActor`, owns authorization and mutation transactions, and invokes `ProjectCommands` for shared behavior. Below the operation seam, Project persistence closes over the verified Workspace partition; it accepts no role and returns no authorization errors. Runtime-server exports Effect constructors and service interfaces without composing Layers. Backend execution middleware builds `ProjectRepository`, `ProjectCommands`, and `ProjectOperations` Layers per Workspace request while the application composition root supplies their static dependencies. HTTP, RPC, and CLI handlers map individual operation methods without changing the application seam. The existing `ProjectQueries` adapter is not part of this write composition or the package-root interface while the synchronized read path remains undecided.

The package has one root barrel. It exports the `Project` domain model, `CreateProjectCommand`, `UpdateProjectCommand`, `ProjectCommands`, capability-wide Project errors, and `ProjectRepository`. `ProjectScope` makes Workspace ownership explicit without introducing an ambient Workspace service.

Repository methods should prefer one named params object:

```ts
readonly get: (
  params: {
    readonly scope: Project.Scope;
    readonly projectId: Project.Type["id"];
  }
) => Effect.Effect<
  Project.Type,
  ProjectNotFoundError | RepositoryError
>;

readonly update: (
  params: {
    readonly scope: Project.Scope;
    readonly project: Project.Type;
  }
) => Effect.Effect<
  Project.Type,
  ProjectNotFoundError | RepositoryError
>;
```

This keeps callsites readable (`repository.update({ scope, project })`) while making Workspace ownership visible in the method interface rather than in every Effect environment. Commands apply domain transitions before persistence, so repository adapters receive materialized entities rather than domain patches. Required command-side retrieval uses `get` and fails with `ProjectNotFoundError`. Additional reads belong on this repository only when a command needs them to enforce Project behavior; optional UI lists, search, and reporting use separately named query modules. Cross-capability invariant checks use named public capability operations rather than another capability's repository.

Keep command-definition helpers private and capability-specific until a second capability proves that a shared abstraction would create leverage.

Do not mechanically create payload, Command, Decision, and Result wrappers for every operation:

- Define direct command schemas and reuse entity fields when their semantics are identical.
- Keep caller-friendly payload schemas in their protocol or runtime.
- Return caller-oriented domain values from runtime methods.
- Return caller-oriented domain values from shared operations. Runtime adapters can infer whether a write happened from their own repository behavior.

## Example: Start Timer

`StartTimerCommand` derives its value schemas from `Timer.fields`. Constructor defaults materialize the Time Record ID, unassigned Project (`null`), and start time exactly once:

```ts
export const StartTimerCommand = Schema.Struct({
  id: GeneratedTimeRecordId,
  projectId: DefaultTimerProjectAssignment,
  startedAt: Timer.fields.startedAt.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});
export type StartTimerCommand = typeof StartTimerCommand.Type;
```

A protocol or future client owns its caller-friendly payload. It calls the standard Effect constructor:

```ts
const command = yield * StartTimerCommand.makeEffect(payload);
```

The resulting Command requires `id`, `projectId`, and `startedAt`. Prediction and transport receive that same value. Decoding an already-materialized Command with `Schema.decodeUnknownEffect(StartTimerCommand)` requires all three and never samples defaults.

`TimeTrackingCommands.startTimer` receives a Command, reads its provisioned `WorkspaceActor`, checks the Workspace-bound repository for an existing Timer, constructs the complete `Timer`, and inserts it. A future client supplies an in-memory repository adapter and its own actor provider; the server supplies the authoritative Postgres adapter and wraps execution in its transaction and authorization operation. Starting while a Timer exists fails with `TimerAlreadyRunningError`; it does not implicitly stop or replace the Timer.

`TimeEntry` is a `Schema.TaggedStruct(...).check(...)`. Its complete interval invariant therefore participates in normal schema construction, union composition, and persistence decoding. `TimeEntryPatch` remains unchecked until a transition merges it with the current entity and constructs the complete checked `TimeEntry`.

## Example: Update Project Patch

`UpdateProjectCommand` uses one sparse `ProjectPatch` rather than commands per field.

```ts
const command =
  yield *
  Schema.decodeUnknownEffect(UpdateProjectCommand)({
    projectId,
    patch,
  });

// ProjectCommands.update
const project =
  yield * repository.findById({ scope, projectId: command.projectId });
if (Object.values(command.patch).every((value) => value === undefined)) {
  return project;
}
const updated = updateProject(project, command.patch);
return yield * repository.update({ scope, project: updated });
```

An empty patch is a successful no-op. The shared workflow returns the current Project and performs no repository write. A future client still delivers the Command: local write detection is an optimization signal, not a delivery decision.

The pure transition merges `ProjectPatch` into the current `Project` and constructs the complete entity. The repository receives that accepted entity, not a generic partial object. Its concrete adapter uses an adapter-private values schema for the exact database write; it does not reuse `ProjectPatch` as a persistence contract. Update spells out its small get/decide/update workflow rather than hiding it behind generic composition. Insert conflicts use `ProjectAlreadyExistsError`; missing entities use `ProjectNotFoundError`. Consumers reference those named error classes directly.

The server applies the patch against current authoritative state. A stale client command can still succeed when unrelated fields changed. Exact-baseline checks should be added only to operations whose meaning requires them.

## Project Lifetime

Projects are permanent after creation in the lean MVP. Their metadata may be corrected, but they are neither archived nor hard-deleted. All Projects remain available for same-Workspace Time Record references.

## Authorization

Protocol owns the two trusted request-snapshot interfaces. `SessionContext` contains `{ session: { id }, user: { id } }`. `WorkspaceContext` contains `{ workspace: { id }, workspaceMember: { id, role } }`, where role is the built-in `Owner`, `Admin`, or `Member` Workspace Role. The backend derives the kernel `WorkspaceActor` from that resolved snapshot and provides it to the request-scoped execution graph. Client-provided Workspace IDs or roles are never security controls.

The runtime-independent `@recount/authorization` module owns the branded `resource:operation` permission primitive, the central permission catalog, and the flat static Workspace-role grant matrix. Permissions model authority and need not correspond one-for-one with capability methods. The module exposes an `Authorization` Effect service with one Layer, an instance `require` operation, and typed default-deny failures. Runtime-server consumes that service rather than defining permission vocabulary or policy. The client may evaluate replicated facts only to improve UX; client permission checks are never security controls.

Protocol middleware composes three stages. Authentication supplies `SessionContext`; Workspace scoping consumes that context plus one normalized, explicit `WorkspaceId` selector and supplies `WorkspaceContext` without authenticating again; execution derives `WorkspaceActor` and locally provides the Workspace-bound service graph. Only verified snapshots become ambient contexts. V1 trusts the request-start Workspace Member and Workspace Role snapshot; a change takes effect on the next request. Missing and inaccessible Workspaces produce the same caller-visible failure. Each application-operation method reads the Workspace Role from `WorkspaceActor` and requires static permissions before entering a mutation transaction. Command execution retains a separate in-transaction policy seam for policies that later read mutable facts and must remain atomic with the write. Persistence modules close over the verified Workspace partition and never perform authorization.

Workspace RBAC is grant-only and deliberately flat. Each Workspace Member has exactly one built-in role; there are no custom roles, inheritance, wildcards, direct grants, explicit denies, or conditional policy language. Owner and Admin receive all Project management permissions. Member receives only permission to list Projects. RBAC answers capability; repositories independently enforce Workspace ownership and any future row-level predicates.

Commands carry neither trusted actor nor Workspace scope. The server resolves `WorkspaceContext` at the request boundary, derives `WorkspaceActor`, and locally provides a fresh Workspace-bound repository, command, and operation graph around the RPC handler. Shared command modules may read `WorkspaceActor` for actor-owned facts and decisions; repository adapters close over the verified Workspace partition. A future runtime supplies its own actor and repository graph. Entities' pure behavior remains context-free.

## Transactions And Concurrency

Each server capability operation guarantees atomicity through a runtime-owned Database transaction. A higher server handler may compose multiple capability operations inside one ambient transaction.

Shared capability modules do not expose `withTransaction` on their repository ports. Their repository ports describe only the persistence facts and writes needed by the business operation. Runtime adapters own atomicity:

- The authoritative application operation wraps command handling in `Database.withTransaction`.
- The Postgres adapter uses the current database transaction supplied by the Database service.
- Module test support may use in-memory repository adapters, but their transaction behavior is not part of the shared capability interface.
- A future runtime must design its own atomic prediction behavior after ADR-0005's re-entry conditions are met.

Use operation-specific concurrency controls rather than universal revisions for now:

- Sparse field patches update only accepted fields.
- Existing-entity operations retrieve current state under an operation-appropriate concurrency guard, validate the complete resulting entity through the shared transition, and persist only the accepted sparse patch.
- Single-row invariants normally use a row lock so concurrent commands re-evaluate against the latest committed state.
- Uniqueness uses database constraints.
- Known zero-row or conflict outcomes map to the operation's existing domain error.
- The authoritative repository adapter maps known SQL outcomes to generic `RepositoryError` variants and unexpected SQL failures to `RepositoryError.Unexpected`; command modules never inspect SQL errors or constraint names.
- Database constraints remain selective integrity safeguards rather than the source of complex domain behavior.

For example, Stop Timer can use `UPDATE ... WHERE stopped_at IS NULL RETURNING ...`. A zero-row result can be reloaded or mapped to `TimerAlreadyStopped` instead of overwriting an existing Time Entry.

## Side Effects

Shared decisions return business state and result variants only. They do not expose email, webhook, billing-provider, replication, or outbox instructions to the client.

The authoritative application flow translates an accepted business result into outbox records inside the same transaction as the business write. An outbox worker performs external work after commit.

Do not send external effects inline before commit. Do not add an in-process message bus merely to invoke local code.

## Command And Request IDs

The current online-first client does not assign a durable local write ID. Ordinary request correlation belongs to the transport. A future durable queue may add a local submission ID without changing the stable domain Command.

No generic server idempotency key or command-receipt protocol is required by the current decision.

Stable entity IDs make retried creates naturally address the same intended entity when the caller supplies the same ID. They do not make every update or side effect idempotent. Operations with non-idempotent consequences may later require operation-specific deduplication or a server idempotency protocol.

Public API callers may omit generated entity IDs for convenience. If they retry an ambiguous create without reusing an ID, duplicate intent is their responsibility under the current contract. A future first-party client must provide stable IDs when it is introduced.

## Future Online-First Optimistic Mutation

No optimistic runtime implementation is checked in. This section describes a possible future direction only; it is blocked by ADR-0005's explicit re-entry decisions. A synchronization adapter does not itself decide how Commands are delivered, failed, or reconciled.

No pending-queue, replay, transport, or synchronization flow is chosen. A future design starts from the four ADR-0005 re-entry decisions, then defines its own runtime interface and tests. It reuses stable Commands and command-side repository laws; it does not restore a removed implementation.

## Testing

Use three test levels.

### Shared Command Tests

Test Command construction and complete command workflows through repository adapters. Test caller payload decoding in the protocol or runtime that owns that payload.

- Use table tests for domain scenarios and edge cases.
- Use property tests for invariants where valuable.
- Use `TestClock` for timestamps sampled during Command construction or execution.
- Supply stable IDs explicitly in most operation tests.
- Assert constructor defaults and strict decoding through each direct named Command schema, then test workflows through the yielded `ProjectCommands` interface. Do not test private lifecycle decisions directly.
- Verify no-op behavior, conflict mapping, sparse accepted writes, and domain errors through the command Facade.
- Maintain one reusable `ProjectRepository` contract suite that tests only repository laws: required retrieval, duplicate handling, sparse patch semantics, and missing entities. Add the real Postgres adapter when database integration fixtures are available.
- Maintain a separate `ProjectCommands` conformance suite. Given identical repository facts, `workspaceId`, and Command, every adapter must produce the same Project or tagged domain error. Different replicas or runtime modules are allowed to produce different outcomes.

### Runtime Module Tests

Test current server behavior through semantic operation methods with small Layers.

- Server flow tests supply `WorkspaceActor`, Command, Database transaction, and outbox adapters; authorization is observed through the public flow methods.
- Verify transaction composition, authoritative domain errors, and interruption behavior.
- Do not mock internal helper functions.

A future client runtime needs its own test strategy only after ADR-0005's re-entry decisions are made.

### Adapter Integration Tests

Test real adapters at their seams.

- Run Postgres tests for partial unique constraints, conditional updates, transaction joining, and outbox atomicity.
- Test generated transport schema round trips.
- Test a future synchronization adapter only after its reconciliation behavior is designed.

Do not duplicate shared command scenarios in server operation tests. Server operations prove authorization and outer transaction composition. Row locking and SQL constraints remain adapter-specific integration concerns. A future runtime may add prediction, delivery, and reconciliation tests after its behavior is designed; durable queue tests belong to that future feature.

## Changeset Verdict

Explicit domain changes are worthwhile, but a universal changeset abstraction is not.

Use:

- A full validated entity for an accepted insert.
- An accepted sparse patch for an update.
- A deletion marker or identity for a delete.
- A named operation result for a genuine atomic multi-write decision.

Do not use:

- Generic ORM dirty tracking as the domain result.
- A universal array of insert/update/delete mutations.
- An operation-specific wrapper around every simple entity or patch.
- Domain events solely to transport current-state writes.

`StartTimer` currently returns `TimerAlreadyRunningError` while a Timer exists, so it is a single insert and does not need `StartTimerChanges`. A future explicit `SwitchTimer` could justify a named result containing the Time Entry produced from the existing Timer and the newly started Time Record.

## Design Patterns In Use

These names are intentionally conventional so future maintainers can look them up.

**Facade** (Gang of Four) / **Application Service** (Domain-Driven Design): `ProjectCommands` is the single shared executable module for Project operations. Direct named schemas expose each strict Command, while caller payloads stay in protocols and capability errors remain direct. Its explicit instance interface exposes `create` and `update` methods. Boundary `SchemaError` remains separate from semantic execution errors. Its one `layer` yields `ProjectRepository`, implements the methods directly, and supplies the Facade.

**Adapter** (Gang of Four) / **Ports and Adapters** (Hexagonal Architecture): `ProjectRepository` is the port that shared operations need. It is an Effect `Context.Service`; runtime-server provides a fresh Workspace-bound authoritative adapter per request, while module tests provide in-memory test support. A future prediction adapter supplies its own actor-bound repository graph. The port is narrow and capability-specific; it is not a generic repository. Methods use named params objects so callsites read as business operations rather than positional plumbing.

**Repository** (Domain-Driven Design / Patterns of Enterprise Application Architecture): `ProjectRepository` mediates between domain operations and persistence. It is intentionally capability-specific and defined as an Effect service because different runtimes provide different adapters.

**Data Mapper** (Patterns of Enterprise Application Architecture): authoritative repository adapters own private row codecs that select, convert, and validate database values as shared entities. Database-specific columns, timestamp representations, and unbranded identifiers do not enter shared entity schemas.

A future physically Workspace-scoped client store may omit a redundant `workspaceId` column. Its repository adapter must validate the shared `Project.workspaceId` ownership fact against the explicit `workspaceId`; this is a persistence mapping, not a second client domain model.

**Transaction Script** (Patterns of Enterprise Application Architecture): each command execution branch is a small script that loads facts, invokes a transition, and writes. This fits current Project behavior better than a rich object graph or event-sourced decider.

**State Machine**: when a lifecycle develops explicit states and richer transition semantics, command handlers may delegate to a private pure state machine that accepts current facts and intent and returns an accepted result. This is an internal escalation from direct Transaction Scripts, not a different public command interface or a required framework for simple modules.

**Actor Model**: actors are a runtime coordination option for long-lived owned state, mailbox ordering, timers, or supervision. They are orthogonal to authorization and database transactions: authorization controls permission, transactions provide durable consistency, and actors provide live process ownership. A server runtime may combine them when each has a distinct responsibility; Project does not need an actor merely to serialize transactional row updates.

**Explicit Execution Scope**: middleware resolves authenticated Session identity and authorized Workspace membership once per invocation. Application flows receive the trusted Workspace ID and role as ordinary inputs and pass only the minimum required scope to command and persistence modules. Pure domain code remains scope-free.

**Functional Core / Imperative Shell**: `Project` domain transitions and the methods provided by `ProjectCommands.layer` form the shared core for Project lifecycle rules and workflows. Runtime-server is the current imperative shell that provides repository adapters, transactions, authorization, and transport. A future client shell may add prediction and reconciliation only under ADR-0005.

**Command Object**: schemas such as `CreateProjectCommand` and `UpdateProjectCommand` describe stable business intent across the client/server seam. Combined with separate query modules where needed, this supports pragmatic CQRS without introducing a command bus or requiring separate databases.

**Contract Test**: one reusable suite specifies `ProjectRepository` laws, while a separate conformance suite specifies `ProjectCommands` behavior through in-memory test support. The authoritative adapter is tested at its own seam. A future prediction adapter must satisfy those existing laws before it enters a runtime.

**Unit of Work**, used only at the runtime transaction seam: `Database.withTransaction` defines the atomic server work unit. Recount does not expose a generic Unit of Work abstraction to domain modules; shared operations just use their repository port.

**Optimistic UI / Pending Command Overlay**: a possible future runtime state pattern. It must not be implemented until ADR-0005's re-entry conditions are decided. It is not a domain changeset pattern.

**Transactional Outbox**: server-only side effects should be written to an outbox inside the same Database transaction as the accepted business write, then performed after commit.

## Patterns To Adopt

- Functional Core / Imperative Shell
- Ports and Adapters at real runtime seams
- Coarse capability packages
- Entity schemas with explicit create/patch variants
- Private deterministic lifecycle decisions inside deep command modules
- Command Facades as the shared module interface
- Deep semantic runtime modules
- Private command workflows hidden behind Facades
- Transaction Script for simple operation workflows
- Private pure state machines for capabilities with explicit states and complex transition semantics
- Actor runtimes only for genuine live coordination, optionally combined with transactions
- Command Objects for stable client/server intent
- Effect Schema for caller payloads, Commands, state, and tagged errors
- Stable client-generated IDs
- Effect Clock during Command construction or execution, according to timestamp semantics
- Narrow capability-specific repository ports as Effect services with local and authoritative adapters
- Runtime-owned Database transactions
- Transactional outbox for external effects
- Operation-specific concurrency guards
- Three-level interface testing

## Patterns To Avoid

- Generic cross-capability client/server repository interfaces
- Generic repositories
- Repository methods that secretly contain the complete application workflow
- Context services around deterministic functions with no supplied capability or state
- One service per command
- Public transition frameworks before concrete reuse exists
- Actors around ordinary transactional CRUD without live coordination requirements
- One package per storage table or shallow entity wrapper
- Generic command buses or in-process mediators
- Full CQRS without separate model needs
- Event Sourcing without a state-history requirement
- Generic domain event arrays for state persistence
- Universal changeset or Unit of Work abstractions
- Global versioning before a concrete consistency requirement
- Server-side side-effect details in shared client-visible results

## Known Future Work

- An optimistic runtime is absent. Its future Command and repository seams remain stable in shared modules under ADR-0005.
- A synchronization source, delivery and retry behavior, reconciliation, and durable-queue decision are required before implementation.
- Workspace and Workspace Member executable command Facades remain absent until a second runtime must share those decisions.

## References

- Gary Bernhardt, [Functional Core, Imperative Shell](https://www.destroyallsoftware.com/screencasts/catalog/functional-core-imperative-shell)
- Gary Bernhardt, [Boundaries](https://www.destroyallsoftware.com/talks/boundaries)
- Alistair Cockburn, [Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/)
- Jeremie Chassaing, [Functional Core](https://thinkbeforecoding.com/post/2018/01/25/functional-core)
- Jeremie Chassaing, [Functional Event Sourcing Decider](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider)
- Electric, [Writes Guide](https://electric-sql.com/docs/guides/writes)
- Effect source, `packages/effect/src/Context.ts`, `Effect.ts`, `Clock.ts`, and `unstable/sql/SqlClient.ts`
- OpenCode reference, `packages/core/src/permission.ts` and `system-context/`, for the split between direct deterministic logic and stateful runtime services
