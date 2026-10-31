# Architecture

Capability modules do not depend on a runtime. The server runtime executes them and is authoritative. A future client will run the same Operations against local rows for optimistic results. Clients already write only through Commands, so keep this seam intact ([ADR-0012](adr/0012-one-write-path-through-the-command-log.md)).

```text
kernel                  IDs, primitives, actors, Transaction, authorization errors
domain → kernel         entities, policy, Commands, operations, repository ports
protocol → kernel       versioned browser-safe RPC contracts (v1/sync also → domain)
runtime-server          SQL adapters, queries, server-only operations, auth, composition
api                     HTTP/RPC transport and Worker bindings
app-ui                  shared browser-safe UI, query/mutation state, host interfaces
web / desktop           host composition; desktop also owns the local Recorder
```

Arrows are imports. Domain does not import the database, the server, transport, browser state, Electron or provider SDKs. `recount/import-ownership` enforces the package boundaries.

Put a type in the package that owns its meaning, not in the package that is shared by the most callers.

- Kernel holds vocabulary that no capability owns: IDs (also external IDs), formats such as `EmailAddress` and `Weekday`, and the execution ports. `WorkspaceRole` is in kernel because `WorkspaceActor` carries it.
- A closed set that grows with the product goes in its capability, for example `IntegrationProvider` in `domain/integrations`.
- Protocol imports only kernel for read contracts, and it declares its own literal sets. Thus a domain change does not change a released read contract. The sync contract uses the domain Workspace Commands and their errors. After a desktop release, change a Workspace Command only by adding an optional field or a new tag. A desktop build decodes responses with the schemas it was built with. After a desktop release, change `v1` only in ways that an older client accepts, and put a breaking change in a new version. Each desktop request carries the version of its build; the server answers a version below its minimum with HTTP 426 before it decodes the request. The `v1` surface test in `packages/protocol` fails a change that would break the oldest served desktop build ([ADR-0012](adr/0012-one-write-path-through-the-command-log.md)).

## Operations

The public operations of a capability own its writes. They load through narrow repository ports, enforce policy, and write atomically through the kernel's `Transaction` port. Each operation takes one Command. Thus a pushed Command and a derived internal action (for example, a Linear import that creates Projects) call the same operation ([ADR-0008](adr/0008-authoritative-capability-operations.md)). Operations with server-specific dependencies (Workspace creation, integrations, invitations) live in runtime-server.

- Repository ports hold only what the operations need. Runtime query services own the caller-facing reads ([ADR-0002](adr/0002-command-side-repositories-and-runtime-owned-reads.md)). `insert` and `update` return the persisted entity. Later logic uses that entity.
- A repository read gives the operation its own entity to change. No other write can change that entity until the transaction ends. Thus two concurrent edits of different fields do not lose a change. The PostgreSQL adapters use `for no key update`, which does not block inserts that refer to the row.
- Capability dependencies stay acyclic. A capability uses only the public surface of a lower capability: its entities, operations, lookup port and exported pure rules. A coordinator (an Import, Workspace creation, invitations) sits above the capabilities that it coordinates. A lower capability never imports it.
- An operation reads only through its own repositories and the lookup ports of other capabilities, inside its transaction. A write to another capability calls the owning operation, not its repository. An operation never uses a query service.
- A query service reads with its own SQL. It can join the tables of other capabilities. It takes no locks, and it does not use operations, repositories or lookup ports.
- A preview of an operation is a query. It shares the decision with the operation as a pure function, not the reads. Each side reads its data in its own way and gives it to that function, so both agree.
- The owning capability owns the state of its entity and its transitions, for example `archivedAt` and `archiveClient`. The capability that makes a new link owns the eligibility rule and its error. For example, Project owns "an archived Client gets no new Projects" (`ClientNotAssignableError`). The owner does not expose lists of eligible records, because eligibility depends on the action. When a second place must make the same decision, the owner of the rule exports it as a pure function (`canAssignClient`), and both places use it.
- The Client, Project and Activity lookups (used by Project and Time Tracking) expose only `getById`. For a missing ID or an ID from another Workspace, they return the owner's NotFound error. They take no lock. An archive at the same time gives the same result as an archive just after the operation, and the archive rules permit that state. A concurrent delete fails on the foreign key.
- A nested `Transaction.run` call joins the outer transaction. An inner success does not commit on its own. A failure that escapes the inner call rolls back the inner work. If the outer call does not catch it, it rolls back everything. On the server, this uses SQL savepoints.
- Entities and transitions are pure. [ADR-0004](adr/0004-command-applicability-and-schema-construction-vocabulary.md) gives the construction vocabulary: decode at edges, `.make` inside, `.makeEffect` for Commands, and a sparse `Patch` merged before invariants are validated.

## Write path

Clients write Workspace data only through `v1/sync/push` ([ADR-0012](adr/0012-one-write-path-through-the-command-log.md)). `CommandDispatcher` in runtime-server maps each Workspace Command to its Operation. It runs the Operation and the Command Log row in one transaction. A Command that is already in the log returns `Duplicate` and does not run again. Server-only coordinators that write Workspace data, such as Imports, dispatch the owner Commands too, so the log is complete.

- A Workspace Command is an envelope (`_tag`, `commandId`) around an `input`. Operations read the `input` only, and each Command declares the errors it `rejects`. A Command in the log is complete: the client sets the IDs and times. Do not read the clock or make an ID inside an Operation when the value belongs to the Command. A Command names the entities that it changes by ID, never by a query such as "the running timer".
- An edit page commits each field as its owner's Command, so a page can show the fields of two capabilities. A composition in `domain/compositions` is only for one intent that must change two owners together or not at all. Its planner is a pure function from the composition to owner Commands, applied in plan order in one transaction. No composition exists yet ([ADR-0012](adr/0012-one-write-path-through-the-command-log.md)).
- A Workspace Command outcome is `Accepted`, `Duplicate` or `Rejected`. `Rejected` carries the domain error, so the UI maps domain error tags to messages.
- The UI pushes one Command for each action with `usePushCommand`. The Commands of a Workspace go to the server one at a time, in the order the UI made them. An accepted push refreshes the mounted queries of the Workspace.

## Error channels

Typed errors are failures that a caller can act on: validation, authorization, absence and conflicts.

- Adapters turn SQL failures, row-decoding failures and impossible states into defects. A missing row keeps its domain meaning.
- `Transaction` adds no infrastructure error. Typed failures and defects both roll back.
- Read RPC handlers map domain failures to wire errors with ordinary catches. The sync contract sends the domain errors of rejected Commands as they are. The RPC defect middleware logs the defect and returns a sanitized `InternalServerError`.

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
