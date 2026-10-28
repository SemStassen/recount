# Architecture

Capability modules do not depend on a runtime. The server runtime executes them and is authoritative. A future client runtime will run the same workflows with its own adapters. Nothing uses this seam yet, but keep it intact ([ADR-0003](adr/0003-defer-optimistic-runtime-preserve-command-seam.md)).

```text
kernel                  IDs, primitives, actors, Transaction, authorization errors
domain → kernel         entities, policy, Commands, operations, repository ports
protocol → kernel       versioned browser-safe RPC contracts
runtime-server          SQL adapters, queries, server-only operations, auth, composition
api                     HTTP/RPC transport and Worker bindings
app-ui                  shared browser-safe UI, query/mutation state, host interfaces
web / desktop           host composition; desktop also owns the local Recorder
```

Arrows are imports. Domain does not import the database, the server, transport, browser state, Electron or provider SDKs. `recount/import-ownership` enforces the package boundaries.

Put a type in the package that owns its meaning, not in the package that is shared by the most callers.

- Kernel holds vocabulary that no capability owns: IDs (also external IDs), formats such as `EmailAddress` and `Weekday`, and the execution ports. `WorkspaceRole` is in kernel because `WorkspaceActor` carries it.
- A closed set that grows with the product goes in its capability, for example `IntegrationProvider` in `domain/integrations`.
- Protocol imports only kernel, and it declares its own literal sets. Thus a domain change does not change a released contract. A desktop build decodes responses with the schemas it was built with. After a desktop release, change `v1` only in ways that an older client accepts, and put a breaking change in a new version.
- Only apps and app-ui import protocol. An RPC handler in `apps/api` turns the payload into a server Command and a domain error into a wire error, so runtime-server, domain and db never depend on the wire contract. (lint: `recount/import-ownership`)

## Operations

The public operations of a capability own its writes. They load through narrow repository ports, enforce policy, and write atomically through the kernel's `Transaction` port. They take canonical domain arguments. Thus an RPC handler (which adapts a materialized Command) and a derived internal action (for example, a Linear import that creates Projects) call the same operation ([ADR-0008](adr/0008-authoritative-capability-operations.md)). Operations with server-specific dependencies (Workspace creation, integrations, invitations) live in runtime-server.

- Repository ports hold only what the operations need. Runtime query services own the caller-facing reads ([ADR-0002](adr/0002-command-side-repositories-and-runtime-owned-reads.md)). `insert` and `update` return the persisted entity. Later logic uses that entity.
- Capability dependencies stay acyclic. A write to another capability calls the owning operation, not its repository. Read-only collaboration uses lookup ports.
- The Client, Project and Activity lookups (used by Project and Time Tracking) expose only `getById`. For a missing ID or an ID from another Workspace, they return the owner's NotFound error. They lock the row of a found entity until the outer transaction ends.
- A nested `Transaction.run` call joins the outer transaction. An inner success does not commit on its own. A failure that escapes rolls back everything. On the server, this uses SQL savepoints.
- Entities and transitions are pure. [ADR-0004](adr/0004-command-applicability-and-schema-construction-vocabulary.md) gives the construction vocabulary: decode at edges, `.make` inside, `.makeEffect` for Commands, and a sparse `Patch` merged before invariants are validated.

## Error channels

Typed errors are failures that a caller can act on: validation, authorization, absence and conflicts.

- Adapters turn SQL failures, row-decoding failures and impossible states into defects. A missing row keeps its domain meaning.
- `Transaction` adds no infrastructure error. Typed failures and defects both roll back.
- A decryption failure stays typed, so the integration repository can report `IntegrationCredentialsUnreadableError`. The user must then replace the credentials.
- RPC handlers map domain failures to wire errors with ordinary catches. The RPC defect middleware logs the defect and returns a sanitized `InternalServerError`.

## Server execution

Session middleware provides a trusted `UserActor` (User ID, name, email, verification, Session ID). Workspace middleware adds a `WorkspaceActor` (Workspace, membership ID, role). Handlers wrap each invocation once in `withUserExecution` or `withWorkspaceExecution`. These build a fresh `userExecutionLayer` or `workspaceExecutionLayer` ([ADR-0005](adr/0005-request-scoped-workspace-execution.md)). Services capture the actor they need when they are built. Workspace-bound repositories stay private and keep the verified Workspace predicate. Commands do not carry caller-supplied authority.

The execution scope follows authority. To create a Workspace or accept an invitation, `UserActor` is sufficient. Roles are stored, but they restrict nothing yet. Operations enforce the capability-specific checks that exist. Internal callers use the trusted actor again. There is no bypass flag.

The Cloudflare Worker builds the HTTP composition for each invocation, locally and in production. Thus its database pools live in the event scope, also for streamed responses. In production, Hyperdrive owns the reusable connections. Locally, it connects directly to Docker PostgreSQL. Effect SQL owns the Drizzle pool. Better Auth owns a separate node-postgres pool on the same URL.

`EmailAddress` decoding trims whitespace and requires lowercase. It does not change the case.

## Host capabilities

Shared UI depends on browser-safe contracts in `packages/app-ui/src/host`. Web and desktop supply the adapters. Electron, IPC and OS access stay in desktop.

| Name | Responsibility |
| --- | --- |
| **Recorder** (`apps/desktop/src/main/recorder`) | Main-process service. Owns Screen Capture and local history for the process lifetime. |
| **RecordingEngine** (`recorder/recording-engine.ts`) | Port for capture and history. One RecordingEngineSession serves history and acquires scoped CaptureSessions. |
| **Recorded Activity** (`packages/app-ui/src/host/recorded-activity.ts`) | Host capability for capture controls and captured history. Not related to the Activity classification of a Workspace. |
| **Work Suggestions** (`apps/desktop/src/main/work-suggestions`) | Local evidence preparation, interval construction, classification validation and reviewable proposals. |
| **Work Classifier** (`native/work-classifier.swift`, `apple-work-classifier.ts`) | Private on-device model adapter. Chooses existing Project and Activity IDs, or unknown. |

Time Tracking owns accepted Time Entries and Timers. It does not own capture or inference. When the user approves a Work Suggestion, only the edited Time Entry fields go through the normal create mutation. Evidence and model output do not leave the device. Refer to [the desktop guide](../apps/desktop/README.md).
