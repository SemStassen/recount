# Architecture

Capability modules are runtime-agnostic; the server runtime executes them authoritatively. A future client runtime should run the same workflows with its own adapters, so keep that seam intact even though nothing uses it yet ([ADR-0003](adr/0003-defer-optimistic-runtime-preserve-command-seam.md)).

```text
kernel                  IDs, primitives, actors, Transaction, authorization errors
domain → kernel         entities, policy, Commands, operations, repository ports
protocol → kernel       versioned browser-safe RPC contracts
runtime-server          SQL adapters, queries, server-only operations, auth, composition
api                     HTTP/RPC transport and Worker bindings
app-ui                  shared browser-safe UI, query/mutation state, host interfaces
web / desktop           host composition; desktop also owns the local Recorder
```

Arrows are imports. Domain never imports database, server, transport, browser state, Electron or provider SDKs; `recount/import-ownership` enforces package boundaries.

## Operations

A capability's public operations own its writes: they load through narrow repository ports, enforce policy, and write atomically through the kernel's `Transaction` port. They take canonical domain arguments, so an RPC handler (adapting a materialized Command) and a derived internal action (such as a Linear import creating Projects) call the same operation ([ADR-0008](adr/0008-authoritative-capability-operations.md)). Operations with server-specific dependencies (Workspace creation, integrations, invitations) live in runtime-server.

- Repository ports hold only what the operations need; caller-facing reads are runtime query services ([ADR-0002](adr/0002-command-side-repositories-and-runtime-owned-reads.md)). `insert` and `update` return the persisted entity, and later logic uses that.
- Capability dependencies stay acyclic. A cross-capability write calls the owning operation, never its repository. Read-only collaboration uses lookup ports exposing only `getById` (Project uses `ClientLookupRepository`; Time Tracking uses `ProjectLookupRepository` and `ActivityLookupRepository`). They return the owner's NotFound error for missing or foreign-Workspace IDs and row-lock the found entity until the outer transaction ends.
- Nested `Transaction.run` calls join the outer transaction: an inner success does not commit on its own, and an escaping failure rolls everything back (SQL savepoints on the server).
- Entities and transitions are pure. Construction vocabulary (decode at edges, `.make` inside, `.makeEffect` for Commands, sparse `Patch` merged before validating invariants) is in [ADR-0004](adr/0004-command-applicability-and-schema-construction-vocabulary.md).

## Error channels

Typed errors are failures a caller can act on: validation, authorization, absence, conflicts. Adapters turn SQL failures, row-decoding failures and impossible states into defects; a missing row keeps its domain meaning. `Transaction` adds no infrastructure error, and both typed failures and defects roll back. Decryption failure stays typed so the integration repository can report `IntegrationCredentialsUnreadableError` (credentials must be replaced). RPC handlers map domain failures to wire errors with ordinary catches; the RPC defect middleware logs the defect and returns a sanitized `InternalServerError`.

## Server execution

Session middleware provides a trusted `UserActor` (User ID, name, email, verification, Session ID); Workspace middleware adds a `WorkspaceActor` (Workspace, membership ID, role). Handlers wrap each invocation once in `withUserExecution` or `withWorkspaceExecution`, which build a fresh `UserExecutionLayer` or `WorkspaceExecutionLayer` ([ADR-0005](adr/0005-request-scoped-workspace-execution.md)). Services capture the actor they need when built. Workspace-bound repositories stay private and keep the verified Workspace predicate; Commands never carry caller-supplied authority.

Execution scope follows authority: creating a Workspace or accepting an invitation needs only `UserActor`. Roles are stored but restrict nothing yet; operations enforce the capability-specific checks that exist. Internal callers reuse the trusted actor, with no bypass flag.

The Cloudflare Worker (locally and in production) builds HTTP composition per invocation, so its database pools live in the event scope, including streamed responses. Hyperdrive owns reusable connections in production; locally it connects straight to Docker PostgreSQL. Effect SQL owns the Drizzle pool and Better Auth a separate node-postgres pool on the same URL.

`EmailAddress` decoding trims whitespace and requires lowercase; it never changes case.

## Host capabilities

Shared UI depends on browser-safe contracts in `packages/app-ui/src/host`; web and desktop supply adapters. Electron, IPC and OS access stay in desktop.

| Name | Responsibility |
| --- | --- |
| **Recorder** (`apps/desktop/src/main/recorder`) | Main-process service owning Screen Capture and local history for the process lifetime |
| **RecordingEngine** (`recorder/recording-engine.ts`) | Port for capture and history; one RecordingEngineSession serves history and acquires scoped CaptureSessions |
| **Recorded Activity** (`packages/app-ui/src/host/recorded-activity.ts`) | Host capability for capture controls and captured history; unrelated to the Workspace's Activity classification |
| **Work Suggestions** (`apps/desktop/src/main/work-suggestions`) | Local evidence preparation, interval construction, classification validation, reviewable proposals |
| **Work Classifier** (`native/work-classifier.swift`, `apple-work-classifier.ts`) | Private on-device model adapter choosing existing Project/Activity IDs or unknown |

Time Tracking owns accepted Time Entries and Timers, never capture or inference. Approving a Work Suggestion sends only the edited Time Entry fields through the normal create mutation; evidence and model output never leave the device. See [the desktop guide](../apps/desktop/README.md).
