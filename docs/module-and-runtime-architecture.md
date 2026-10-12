# Module and Runtime Architecture

Recount has runtime-agnostic capability modules and an authoritative server runtime. The intended client/server seam is a deliberate architectural constraint: a future client runtime should execute shared command workflows by providing its own adapters. That runtime is deferred, not abandoned or implemented.

```text
kernel                  IDs, primitives, actors, generic ports/errors
modules → kernel        entities, policy, Commands, shared workflows/ports
protocol → kernel       independently versioned browser-safe RPC contracts
runtime-server          server adapters, queries, operations, composition
backend                 authentication and HTTP/RPC execution
interface               shared browser-safe UI, query/mutation state, host interfaces
web / desktop           host composition; desktop also owns its local recorder
```

Arrows above mean imports. Runtime-server imports modules/kernel and supplies database/provider adapters; backend composes runtime-server with protocol and infrastructure. Interface imports browser-safe module schemas, protocol, kernel, and UI. Web and desktop compose interface. Modules import neither database/server/transport code nor browser state, Electron, or provider SDKs. Protocol currently imports kernel rather than modules. Package manifests define the actual export surfaces; [the task map](index.md) connects these layers by capability.

## The shared operation seam

A materialized Command expresses caller intent. A capability's public operations own its write behavior: load through narrow repository ports, enforce capability policy, and coordinate atomic writes through the kernel's `Transaction` interface. Operations accept canonical domain arguments, independent of whether they came from a Command or another capability's derived action. Effect Layers supply adapters; the operations know their contracts rather than their runtime technology.

Project, Client, Activity, Time Tracking, and Workspace updates expose public operations independent of Commands under [ADR-0008](adr/0008-authoritative-capability-operations.md). Their RPC entrypoints materialize Commands and adapt their values directly; integration imports call Project operations with constructed domain values. There is no separate command-handler or per-action creation interface for shared operations. Time Tracking accepts action-specific fields and derives ownership from the trusted actor. Workspace creation and Integration operations follow the same input separation while remaining server-owned.

Today, runtime-server provides SQL adapters and the backend invokes those workflows. Later, a client runtime may provide local adapters and execute the same decision logic for prediction. Keep those workflows and ports agnostic now so that future work can cross this seam without extracting domain behavior from database or transport code. The intended future executor is sufficient reason to retain this seam; a second shipping adapter is not required.

The seam is not a promise of interchangeable persistence guarantees. Each runtime must define lookup, ownership, transaction, and rollback behavior that satisfies the workflows it executes. Client prediction cannot establish server authority. Caller-facing reads remain runtime-owned and do not enlarge command repositories into a shared UI read model.

### Entry points

Capability `index.ts` files expose the interface for consumers. Where present, `composition.ts` exposes ports, row codecs, and operation Layers needed by runtime assembly. A service token may be reachable from both when another capability requires the same contract that a runtime implements; duplicate exports do not require duplicate services.

Within a capability, use relative imports. Across capabilities, use the other capability's public entry point. Runtime adapters and composition roots may use `/composition`. Package exports restrict package-specifier subpaths; they do not mechanically prevent every internal relative/alias import. This is an authoring rule, not a claim that the entire dependency graph is currently enforced by a dedicated linter.

Capabilities may depend on one another through public operations and needed command-side ports; keep the capability dependency graph acyclic. Cross-capability writes invoke the owning operation rather than bypassing its policy through a repository. Runtime composition supplies adapters and wires the graph; it does not move domain decisions into the caller. Integration imports invoke `ProjectOperations`, which uses Client's public lookup port. Project and Client do not depend back on Integrations. Read-only collaboration uses explicit command-side lookup repositories when the consuming capability owns the decision: Project depends on `ClientLookupRepository`, and Time Tracking depends on `ProjectLookupRepository` and `ActivityLookupRepository`. These public ports expose only `getById`, returning the owning capability's NotFound error for missing or foreign-Workspace IDs; mutation repositories expose only insert, update, and delete on the owning capability's composition surface. Owning operations consume their lookup and mutation repositories directly; runtime composition supplies both adapters, without routing lookups through mutation repositories. Lookups run inside the consuming operation's transaction and protect found entities from concurrent modification or deletion until the outer transaction completes. The server adapters retain Workspace predicates and use row locks to uphold that contract. Coordination requiring both directions belongs above the capabilities, not in mutually dependent operations.

An outer workflow may compose other transactional workflows. Nested `Transaction.run` calls participate in that outer atomic scope: a nested success is not an independent commit, and an escaping failure rolls back the composed work. The server SQL adapters provide this through Effect SQL's transaction context and savepoints; a future runtime adapter must uphold the same outer rollback guarantee without necessarily implementing SQL savepoints.

Pure schemas needed by both forms and server execution live in capability modules. The shared `Workspace`, `User`, and `LinearCredentialsValue` schemas define field validation; interface forms select their fields and type editable defaults with the form schema's `Encoded` type. Forms decode submitted values before invoking their transport. OTP rules remain local to the authentication UI. Protocol schemas remain independently owned, versioned wire contracts.

Sharing a schema or operation does not move execution to the client. Workspace update Commands, policy, operations, and repository ports live in capability modules for future runtime reuse; the server supplies its SQL adapter and is the only executor today. Workspace creation, identity creation and updates, and integration provider calls remain in runtime-server. Credential redaction, encryption, database adapters, and authoritative execution remain server-owned today. Capability action policies stay in their runtime-agnostic operations; server-only schemas stay with the runtime until another caller needs them.

## Commands

A Command represents caller intent that crosses a transport boundary or must later run in another runtime. Keep a Command server-only when its operation is server-specific and has no intended shared executor; place it with its server runtime. Current server-only execution does not make an operation server-specific when it belongs at the deferred client/server seam. Protocol handlers materialize payloads with `Command.makeEffect` and adapt the resulting values into operation arguments. System-derived work constructs canonical domain values directly and invokes the same owning operation, without synthetic Commands.

A capability operation module holds load-decide-write behavior intended for shared execution, including the deferred client runtime. Its repository port contains only the reads and writes those operations need. UI reads belong to runtime query services. The public interface should own policy or atomic behavior rather than merely forwarding to a repository. Operations with server-specific dependencies remain in runtime-server; the word “operation” does not itself determine placement.

## Server execution

Backend middleware authenticates the Session and resolves a trusted `WorkspaceActor`. Workspace RPC handlers use `withWorkspaceExecution` to provide a fresh, centrally composed `WorkspaceExecutionLayer` per invocation. The Layer exposes operations and queries; Workspace-bound repositories remain private dependencies. The wrapper preserves any additional handler dependencies for the caller to supply. Repositories retain the verified Workspace predicate; commands never receive caller-controlled authority or Workspace scope.

Public operations enforce capability-specific action and target authorization wherever such rules exist, regardless of caller origin. Pure policy functions may express decisions, but operations are responsible for invoking them. Internal callers reuse the trusted actor context; there is no authorization-bypass flag or implicit elevation for derived work. Project currently preserves Workspace-member access and client-assignment checks without introducing new role-specific restrictions. Future background sync must define its authority explicitly.

Execution scope follows authority, not capability names. Session-authorized operations such as creating a Workspace use application-composed operations and the current `SessionActor`; they do not require membership in an existing Workspace. Their cross-capability dependencies are wired in application composition. The persistent Bun server acquires database pools and encryption at application scope. The Cloudflare Worker builds HTTP composition inside each invocation: its pools and the authentication/repository dependencies that capture them share the event scope, which remains alive through streamed responses. Hyperdrive owns the reusable origin-side connections; Worker-side sockets are not shared across invocations. Effect SQL owns a native PostgreSQL pool for Drizzle; Better Auth retains a separate node-postgres pool using the same connection string. Drizzle's Effect codecs own timestamp decoding.

Workspace creation uses application-composed `WorkspaceCreationOperations` and its insert-only repository. Renaming uses shared `WorkspaceOperations` with a command-side repository port; server request composition supplies a private SQL adapter bound to the verified `WorkspaceActor`. Only Owners and Admins may rename their Workspace; the update patch changes its name, not its ID or slug. Create and list RPCs remain Session-authorized, while update also requires Workspace middleware.

Workspace Members may update their own Workspace username through shared `WorkspaceMemberOperations.updateSelf`. The command accepts only a username Patch; the operation derives the target membership ID from the trusted actor. Internal `WorkspaceMemberRepository.get(id)`, `update(member)`, and `WorkspaceMemberQueries.get(id)` accept explicit membership IDs but constrain all reads and writes to the actor's Workspace. The public `get-self` RPC derives the ID from that actor rather than accepting caller input. The server-owned `WorkspaceMemberCreationRepository` supplies the separate insert port used during Workspace creation. No caller-supplied member ID, role, or User identity can be changed through `update-self`. This does not update the User's full name or memberships in other Workspaces.

If the actor's membership disappears after authorization, `getSelf` and update report an internal `WorkspaceMemberNotFoundError`, mapped to Forbidden at transport. Database failures remain InternalServerError.

Capability operations own atomic scope through the environment-agnostic `Transaction` port. Runtime adapters implement its transaction and rollback guarantees. Operations remain server-only when they orchestrate server-specific concerns. Protocol handlers decode payloads, materialize/adapt Commands, and map errors. Database adapters map database failures. Entities and transitions remain pure.

## Future client runtime

The Command, public operation, repository, and Transaction interfaces preserve future client execution: an executor may adapt materialized Commands into the same operations with its own adapters. There is no browser command executor, delivery queue, retry protocol, or reconciliation flow today. Query atoms do not fill that role.

Before implementation, decide the authoritative read/synchronization source, ordered delivery and ambiguous-failure retries, reconciliation of accepted/rejected/stale Commands, and whether a queue exists with defined persistence/recovery. Establish stable IDs and defaults, client adapter semantics, and authoritative authorization/transaction outcomes as part of those decisions. [ADR-0003](adr/0003-defer-optimistic-runtime-preserve-command-seam.md) is the re-entry gate.

## Host capabilities

Keep runtime, evidence, and derived proposals distinct:

| Name | Responsibility |
| --- | --- |
| **Desktop product** (`apps/desktop`) | One build and distribution package containing the application and recorder runtimes |
| **Application runtime** (`apps/desktop/src/application`) | Interactive application: main process, preload, renderer, native integrations, and on-demand classification |
| **Recorder** (`apps/desktop/src/recorder`) | Independent background runtime owning Screen Capture and local history access |
| **Recorded Activity** (`packages/interface/src/platform/recorded-activity.ts`) | Browser-safe host capability for capture controls and captured history; distinct from the Workspace's Activity classification |
| **Work Suggestions** (`apps/desktop/src/application/main/work-suggestions`) | Evidence preparation, bounded interval construction, classification validation, and reviewable proposals |
| **Work Classifier** (`native/work-classifier.swift`, `apple-work-classifier.ts`) | Private model adapter selecting existing Project/Activity IDs or unknown; not interval construction or approval |

Time Tracking owns accepted Time Entries and timers, not capture or inference. The classifier remains replaceable at the workflow's injected `classify` operation; provider-specific prompts, budgets, and process protocols stay behind that boundary.

Shared interface code depends on narrow browser-safe host interfaces in `packages/interface/src/platform`. Web and desktop supply their implementations. Operations may return environment-free Effects with recovery-relevant tagged errors. The interactive application runtime lives under `apps/desktop/src/application/{main,preload,renderer,bridge}`; the first three directories name execution contexts, and `bridge` contains Electron-free IPC declarations and codecs. The application main process creates windows and owns native integrations and recorder discovery. The renderer runs the shared UI; preload exposes its application bridge through Electron IPC. The independent recorder process owns capture and history. Desktop-local recorded-activity operation schemas in `apps/desktop/src/shared/recorded-activity-contracts.ts` are shared by renderer IPC and recorder RPC; IPC and RPC declarations explicitly bind those shared schemas to their transports. Adapters own channel names, encoding, and validation; forwarding methods remain explicit, and native-only evidence reads and recorder shutdown stay outside the renderer contract. Electron IPC and OS integrations stay in the desktop product; desktop-local contracts do not belong in the backend protocol package. [Desktop guide](../apps/desktop/README.md), [ADR-0007](adr/0007-separate-capture-intent-from-history-availability.md).

The Recorded Activity host interface describes capture readiness and Recorded Activity, not Screenpipe wire responses. The native recorder adapter decodes the pinned collector response and selects only app/window metadata, frame counts, estimated active time, and the range for the UI. `captureEnabled` is the saved on/off choice, distinct from runtime capture state. Retry preserves that choice; it does not enable disabled capture. Collector-specific state and response fields stay in desktop.

## Local Work Suggestions

The application main process owns the experimental local interval-to-suggestions workflow: native-only chronological recorder reads, deterministic candidate preparation, classification validation, and on-demand Swift classifier lifetime. Requests accept any finite, positive-length interval without a range-length cap; the review UI defaults to a selected day. The classifier alone invokes Apple's on-device Foundation Models; it is independent of the renderer and recorder/capture lifecycle. Shared interface owns domain-shaped browser-safe host contracts and ephemeral review/approval UI, not inference algorithms, prompts, process protocols, or model/provider configuration. Web composition reports the capability unsupported.

Generation reads a local evidence snapshot and a selected Workspace catalog snapshot without executing Workspace Commands. Individual approval explicitly transfers only edited Time Entry fields through the existing authoritative server create mutation; raw observations, evidence identities, and model outputs are neither uploaded nor persisted. This is not a client command executor and adds no delivery queue or reconciliation path. [Desktop guide](../apps/desktop/README.md#local-work-suggestions-experimental-mac-mvp).

## Decisions

- [ADR-0002: Command workflows, ports, atomic scope, and reads](adr/0002-command-side-repositories-and-runtime-owned-reads.md)
- [ADR-0003: Defer the optimistic runtime](adr/0003-defer-optimistic-runtime-preserve-command-seam.md)
- [ADR-0004: Commands only at intent seams](adr/0004-command-applicability-and-schema-construction-vocabulary.md)
- [ADR-0005: Bind Workspace execution per request](adr/0005-request-scoped-workspace-execution.md)
- [ADR-0007: Capture ownership and history availability](adr/0007-separate-capture-intent-from-history-availability.md)
- [ADR-0008: Authoritative capability operations](adr/0008-authoritative-capability-operations.md)

See [the decision index](adr/README.md) for change triggers and consolidated decision history.
