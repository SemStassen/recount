# Module and Runtime Architecture

Recount has runtime-agnostic capability modules and an authoritative server runtime. The intended client/server seam is a deliberate architectural constraint: a future client runtime should execute shared command workflows by providing its own adapters. That runtime is deferred, not abandoned or implemented.

```text
kernel                  IDs, primitives, actors, Transaction, authorization errors
domain → kernel         entities, policy, Commands, shared workflows/ports
protocol → kernel       independently versioned browser-safe RPC contracts
runtime-server          server adapters, queries, operations, composition
api                     HTTP/RPC transport and Worker binding assembly
app-ui                  shared browser-safe UI, query/mutation state, host interfaces
web / desktop           host composition; desktop also owns its local recorder
```

Arrows above mean imports. Runtime-server imports domain/kernel and supplies authentication, database/provider adapters, and authoritative execution; API composes runtime-server with protocol and infrastructure. App-ui imports browser-safe domain schemas, protocol, kernel, and UI. Web and desktop compose app-ui. Domain imports neither database/server/transport code nor browser state, Electron, or provider SDKs. Protocol currently imports kernel rather than domain. Package manifests define the actual export surfaces; [the task map](README.md) connects these layers by capability.

## The shared operation seam

A materialized Command expresses caller intent. A capability's public operations own its write behavior: load through narrow repository ports, enforce capability policy, and coordinate atomic writes through the kernel's `Transaction` interface. Operations accept canonical domain arguments, independent of whether they came from a Command or another capability's derived action. Effect Layers supply adapters; the operations know their contracts rather than their runtime technology.

Project, Client, Activity, Time Tracking, and Workspace updates expose public operations independent of Commands under [ADR-0008](adr/0008-authoritative-capability-operations.md). Their RPC entrypoints materialize Commands and adapt their values directly; integration imports call Project operations with constructed domain values. There is no separate command-handler or per-action creation interface for shared operations. Time Tracking accepts action-specific fields and derives ownership from the trusted actor. Workspace creation and Integration operations follow the same input separation while remaining server-owned.

Today, runtime-server provides SQL adapters and the backend invokes those workflows. Later, a client runtime may provide local adapters and execute the same decision logic for prediction. Keep those workflows and ports agnostic now so that future work can cross this seam without extracting domain behavior from database or transport code. The intended future executor is sufficient reason to retain this seam; a second shipping adapter is not required.

The seam is not a promise of interchangeable persistence guarantees. Each runtime must define lookup, ownership, transaction, and rollback behavior that satisfies the workflows it executes. Client prediction cannot establish server authority. Caller-facing reads remain runtime-owned and do not enlarge command repositories into a shared UI read model.

### Entry points

Capability `index.ts` files expose behavior and values for consumers. Domain `ports.ts` files export contracts and row codecs needed by executors; runtime `adapters.ts` files export concrete implementations needed by assembly. `composition.ts` owns dependency wiring in execution roots, not export-only capability surfaces. A capability does not assemble another capability’s dependencies.

Within a capability, use relative imports. Across capabilities, use public entry points; executors may use `/ports` and `/adapters`. Packages depend on shared contracts rather than application implementations, and production modules exclude test support. The `recount/import-ownership` lint rule checks literal imports and re-exports, including relative paths and repository aliases, for these ownership rules. Domain imports are restricted to domain, kernel, and Effect; browser UI cannot import server/database or native host implementations. Package manifests define supported export subpaths.

Capabilities may depend on one another through public operations and needed command-side ports; keep the capability dependency graph acyclic. Cross-capability writes invoke the owning operation rather than bypassing its policy through a repository. Runtime composition supplies adapters and wires the graph; it does not move domain decisions into the caller. Integration imports invoke `ProjectOperations`, which uses Client's public lookup port. Project and Client do not depend back on Integrations. Read-only collaboration uses explicit command-side lookup repositories when the consuming capability owns the decision: Project depends on `ClientLookupRepository`, and Time Tracking depends on `ProjectLookupRepository` and `ActivityLookupRepository`. These public ports expose only `getById`, returning the owning capability's NotFound error for missing or foreign-Workspace IDs; mutation repositories expose only insert, update, and delete on the owning capability's composition surface. Owning operations consume their lookup and mutation repositories directly; runtime composition supplies both adapters, without routing lookups through mutation repositories. These Project, Client, and Activity lookups run inside the consuming operation's transaction and protect found entities from concurrent modification or deletion until the outer transaction completes. The server adapters retain Workspace predicates and use row locks to uphold that contract. Coordination requiring both directions belongs above the capabilities, not in mutually dependent operations.

An outer workflow may compose other transactional workflows. Nested `Transaction.run` calls participate in that outer atomic scope: a nested success is not an independent commit, and an escaping failure rolls back the composed work. The server SQL adapters provide this through Effect SQL's transaction context and savepoints; a future runtime adapter must uphold the same outer rollback guarantee without necessarily implementing SQL savepoints.

Pure schemas needed by both forms and server execution live in capability modules. The shared `Workspace`, `User`, and `LinearCredentialsValue` schemas define field validation; interface forms select their fields and type editable defaults with the form schema's `Encoded` type. Forms decode submitted values before invoking their transport. OTP rules remain local to the authentication UI. Protocol schemas remain independently owned, versioned wire contracts.

Sharing a schema or operation does not move execution to the client. Workspace update Commands, policy, operations, and repository ports live in capability modules for future runtime reuse; the server supplies its SQL adapter and is the only executor today. Workspace creation, identity creation and updates, and integration provider calls remain in runtime-server. Credential redaction, encryption, database adapters, and authoritative execution remain server-owned today. Capability action policies stay in their runtime-agnostic operations; server-only schemas stay with the runtime until another caller needs them.

## Error channels

Public operation and repository error channels describe failures a caller can act on: validation, authorization, absence, conflicts, and recovery-relevant domain outcomes. Adapters handle their own infrastructure failures. SQL execution and stored-row decoding failures become defects; a missing row retains the caller-defined domain meaning. Impossible internal states are defects rather than generic repository errors.

The `Transaction` port preserves the workflow's typed failures without adding an infrastructure error. Both typed failures and defects roll back participating writes. The server transaction adapter promotes SQL control failures to defects. Any future retry policy must classify transient failures and establish safe replay scope before promoting exhausted failures; this does not implement the deferred client retry runtime.

Encryption with the configured key exposes no recoverable encryption failure. Decryption stays typed inside the encryption module so the integration repository can translate it into `IntegrationCredentialsUnreadableError`, meaning credentials must be replaced. Authentication SDK failures become defects; absence of a session remains a deliberate unauthorized outcome.

RPC handlers translate request validation, authorization, and domain failures into public wire errors with ordinary Effect catches. The shared RPC defect middleware logs the original defect and returns a sanitized `InternalServerError`; it preserves interruption. Defects terminate the affected work, not the server process. Invalid server-produced data is an internal failure, not a client BadRequest.

## Commands

Entities use explicit Effect schemas. A sparse `Patch` expresses omission as unchanged; merge it into the entity before validating complete invariants. Decode unknown values at untrusted edges, use `.make` for trusted canonical values, and `.makeEffect` to materialize Commands and their defaults. [ADR-0004](adr/0004-command-applicability-and-schema-construction-vocabulary.md) explains this construction vocabulary; [frontend forms](guides/frontend.md#forms-and-sparse-updates) applies it to editable input.

A Command represents caller intent that crosses a transport boundary or must later run in another runtime. Keep a Command server-only when its operation is server-specific and has no intended shared executor; place it with its server runtime. Current server-only execution does not make an operation server-specific when it belongs at the deferred client/server seam. Protocol handlers materialize Commands with `Command.makeEffect` and adapt their values into operation arguments. Server-only actions may pass decoded canonical inputs directly when a Command would merely repeat the wire schema without defaults. Invitation acceptance and revocation use the decoded invitation ID; invitation creation retains a Command to generate its ID. System-derived work constructs canonical domain values directly and invokes the same owning operation, without synthetic Commands.

Repository `insert` and `update` methods return the newly persisted entity. Subsequent domain logic uses that returned entity rather than the input snapshot.

A capability operation module holds load-decide-write behavior intended for shared execution, including the deferred client runtime. Its repository port contains only the reads and writes those operations need. UI reads belong to runtime query services. The public interface should own policy or atomic behavior rather than merely forwarding to a repository. Operations with server-specific dependencies remain in runtime-server; the word “operation” does not itself determine placement.

## Server execution

`EmailAddress` decoding trims surrounding whitespace and requires lowercase addresses; it does not change case. Trusted constructors require trimmed lowercase values. Transport edges decode email before materializing Commands; authenticated actor snapshots use trusted constructors. Backend Session middleware provides a trusted `UserActor` with User ID, full name, email, verification state, and the authenticated Session ID. Workspace middleware additionally resolves a trusted `WorkspaceActor` containing Workspace ID, membership ID, and role. User RPC handlers use `withUserExecution` to provide a fresh `UserExecutionLayer`; Workspace RPC handlers use `withWorkspaceExecution` to provide `WorkspaceExecutionLayer`, which extends the user Layer with Workspace services. Choose the appropriate wrapper once per invocation rather than nesting both wrappers. The Layer exposes operations and queries; Workspace-bound repositories remain private dependencies. The wrapper preserves any additional handler dependencies for the caller to supply. Repositories retain the verified Workspace predicate; commands never receive caller-controlled authority or Workspace scope.

Role-based authorization is deferred until it can be introduced as a general feature. Roles remain part of membership data, but do not restrict actions today. Public operations enforce other capability-specific action and target authorization wherever such rules exist, regardless of caller origin. Pure policy functions may express decisions, but operations are responsible for invoking them. Internal callers reuse the trusted actor context; there is no authorization-bypass flag or implicit elevation for derived work. Project currently preserves Workspace-member access and client-assignment checks without introducing new role-specific restrictions. Future background sync must define its authority explicitly.

Execution scope follows authority, not capability names. User-authorized operations such as creating a Workspace and accepting an invitation capture `UserActor` when constructed in `UserExecutionLayer`; they do not require membership in an existing Workspace. Workspace creation uses the captured `UserActor.sessionId` to update the Session's active Workspace. `WorkspaceExecutionLayer` provides and exposes the same user service graph alongside services that capture `WorkspaceActor`. Services capture only the scope they need, and user services never require `WorkspaceActor`. Both request Layers receive their enclosing runtime's infrastructure. The Cloudflare Worker, used locally and in production, builds HTTP composition inside each invocation: its pools and the authentication/repository dependencies that capture them share the event scope, which remains alive through streamed responses. Production Hyperdrive owns the reusable origin-side connections; its local binding connects to Docker PostgreSQL. Worker-side sockets are not shared across invocations. Effect SQL owns a native PostgreSQL pool for Drizzle; Better Auth retains a separate node-postgres pool using the same connection string. Drizzle's Effect codecs own timestamp decoding.

Workspace creation, membership self-updates, and invitation acceptance follow these scopes. See [Workspace access workflows](guides/workspace-access.md) for admission rules, reference ports, transaction boundaries, and deferred concurrency/delivery behavior.

Capability operations own atomic scope through the environment-agnostic `Transaction` port. Runtime adapters implement its transaction and rollback guarantees. Operations remain server-only when they orchestrate server-specific concerns. Protocol handlers decode payloads, materialize/adapt Commands, and map errors. Database adapters map database failures. Entities and transitions remain pure.

## Future client runtime

A future executor may adapt materialized Commands into the same operations with client adapters. [ADR-0003](adr/0003-defer-optimistic-runtime-preserve-command-seam.md) owns the re-entry decisions for synchronization, delivery, retries, and reconciliation. Query atoms are server-backed state today.

## Host capabilities

Keep runtime, evidence, and derived proposals distinct:

| Name | Responsibility |
| --- | --- |
| **Desktop product** (`apps/desktop`) | One build and distribution package containing the application and recorder runtimes |
| **Application runtime** (`apps/desktop/src/application`) | Interactive application: main process, preload, renderer, native integrations, and on-demand classification |
| **Recorder** (`apps/desktop/src/recorder`) | Independent background runtime owning Screen Capture and local history access |
| **RecordingEngine** (`apps/desktop/src/recorder/recording-engine.ts`) | Recorder-owned port for capture and local history; one RecordingEngineSession serves history and acquires scoped CaptureSessions |
| **Recorded Activity** (`packages/app-ui/src/host/recorded-activity.ts`) | Browser-safe host capability for capture controls and captured history; distinct from the Workspace's Activity classification |
| **Work Suggestions** (`apps/desktop/src/application/main/work-suggestions`) | Evidence preparation, bounded interval construction, classification validation, and reviewable proposals |
| **Work Classifier** (`native/work-classifier.swift`, `apple-work-classifier.ts`) | Private model adapter selecting existing Project/Activity IDs or unknown; not interval construction or approval |

Time Tracking owns accepted Time Entries and timers, not capture or inference. The classifier remains replaceable at the workflow's injected `classify` operation; provider-specific prompts, budgets, and process protocols stay behind that boundary.

Shared interface code depends on browser-safe contracts in `packages/app-ui/src/host`; web and desktop supply adapters. Environment-free Effects expose recovery-relevant tagged errors. Electron IPC, OS access, local recorder RPC, and recording engine wire decoding stay in desktop. [The desktop guide](../apps/desktop/README.md) traces those requests and owns capture/retry behavior; [ADR-0007](adr/0007-separate-capture-intent-from-history-availability.md) records local ownership and independent lifetime.

## Local Work Suggestions

The application main process owns the experimental local interval-to-suggestions workflow: native-only chronological recorder reads, deterministic candidate preparation, classification validation, and on-demand Swift classifier lifetime. Requests accept any finite, positive-length interval without a range-length cap; the review UI defaults to a selected day. The classifier alone invokes Apple's on-device Foundation Models; it is independent of the renderer and recorder/capture lifecycle. Shared interface owns domain-shaped browser-safe host contracts and ephemeral review/approval UI, not inference algorithms, prompts, process protocols, or model/provider configuration. Web composition reports the capability unsupported.

Generation reads a local evidence snapshot and a selected Workspace catalog snapshot without executing Workspace Commands. Individual approval explicitly transfers only edited Time Entry fields through the existing authoritative server create mutation; raw observations, evidence identities, and model outputs are neither uploaded nor persisted. This is not a client command executor and adds no delivery queue or reconciliation path. [Desktop guide](../apps/desktop/README.md#local-work-suggestions-experimental-mac-mvp).

## Decisions

Read [the ADR index](adr/README.md) when changing these boundaries. It maps each accepted decision to its change triggers.
