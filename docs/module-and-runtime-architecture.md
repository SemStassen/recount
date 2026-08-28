# Module and Runtime Architecture

This is the short guide to Recount's current write architecture and its preserved future prediction seam. Current UI and desktop work use the authoritative server; an optimistic runtime is deferred. For the full decision record, see [ADR-0005](./adr/0005-defer-optimistic-runtime-preserve-command-seam.md) and [Shared Domain Modules and Optimistic Runtimes](./shared-core-architecture.md).

## The shape

Recount uses a **functional core and imperative shells**.

```text
                         @recount/kernel
                  IDs, primitives, shared schema tools
                                  ▲
                 ┌────────────────┴────────────────┐
                 │                                 │
        @recount/modules/*                 @recount/protocol
   capability behavior and ports       wire contracts and trusted
                                       request-context interfaces
                 ▲                                 ▲
                 └────────────┬────────────────────┘
                              │
                    @recount/runtime-server
                 database adapters and operations
                              ▲
                              │
                          interface
```

Dependencies point inward. A module may use `@recount/kernel`, but not server, database, or transport packages. The shared Command and repository seams deliberately remain runtime-independent, so a future optimistic runtime can use them without giving shared code browser or server knowledge.

## What a capability module contains

A package under `packages/modules/*` represents a business capability, such as Project, TimeTracking, Workspace Member, or Identity. It is not a package per database table or CRUD endpoint.

A typical capability has these parts:

| Part | Responsibility |
| --- | --- |
| Entity and primitives | Describe valid state and state-to-state transitions. `Project` and `updateProject` are examples. Command-to-entity construction stays in the command module. |
| Named command schemas | Describe stable caller intent directly, such as `CreateProjectCommand`. Constructor defaults define caller omissions during materialization; modules do not export separate `Input` schemas or one-property command wrappers. |
| Command module | Loads the facts needed for a capability operation, invokes pure transitions, maps expected outcomes, and asks its repository port to persist. `ProjectCommands` is the example. |
| Repository port | Declares the narrow facts and writes that the command module needs. It is a capability-specific `Context.Service`, not a generic repository. |
| Capability errors | Name expected business outcomes, such as a missing Project or a duplicate Project identity. |

The package presents a small semantic interface, not its internal helpers or storage plan. This makes it a deep module: callers ask to create or update a Project without learning how projects are stored or how the operation reaches its decision.

## Where a rule belongs

Use the facts a rule needs to choose its home.

| Rule | Home |
| --- | --- |
| A value has the right format, such as a `Slug`, `Email`, or ID | Kernel primitive or entity field schema |
| An entity remains valid after a transition, such as a Time Entry ending after it starts | Pure entity transition |
| An operation needs current capability facts, such as finding a Project before updating it | Capability command module using its repository port |
| An operation needs authenticated identity, Workspace membership, permissions, a transaction, or several capabilities | Server application operation and request middleware |
| A row must be loaded, inserted, updated, scoped, or mapped to database errors | Repository adapter |
| A future local prediction, delivery, or reconciliation concern | A future runtime, after ADR-0005's re-entry conditions are decided |
| HTTP/RPC extraction and wire error projection | Protocol adapter |

Repositories do not accept generic `Partial<Entity>` values. A domain workflow either supplies a materialized entity or accepted patch, or it uses a named narrow persistence operation when the application owns only a projection of an external record. For example, Better Auth owns the full session record, so setting `lastActiveWorkspaceId` should be a specific session persistence operation, not a generic session patch.

## Payload, command, and scope

A protocol or runtime owns its caller-friendly payload schema. A capability module owns one stable, complete Command. The payload may omit constructor-defaulted values; materialization fills them exactly once.

```text
Payload { name }
  -> CreateProjectCommand.makeEffect(payload)
Command { id, name, isBillable }
```

The Command type contains every generated or normalized caller-intent value needed for prediction and transport. Decoding an already-materialized Command requires those values and never resamples them. Modules do not export separate `Input` schemas.

A command contains caller intent only. It does not contain trusted user identity, Workspace role, or server-derived ownership. The server derives `WorkspaceActor` from authenticated request context and provides it to a fresh Workspace-bound execution graph. A future runtime supplies its own actor and repository graph; actor facts are never client authority on the server.

## Current mutation path and future seam

A Project create currently follows one authoritative path.

```text
UI value
  -> protocol payload decode
  -> CreateProjectCommand.makeEffect(payload)
  -> authenticate Session and resolve Workspace membership
  -> authorize the operation
  -> open a database transaction
  -> run ProjectCommands against the database repository adapter
  -> commit and return the authoritative Project
```

The Command schema and command-side repository seam preserve a possible future prediction path. Module tests use in-memory adapters to verify the shared command behavior, but those adapters are test support, not a current runtime. A future runtime may run the same command module only after its authoritative read source, delivery and retry behavior, reconciliation rules, and durable-queue decision are designed.

## What this buys us

- **Stable intent:** generated IDs and other caller-intent facts materialize exactly once per current protocol call and can later be supplied by a first-party client.
- **One behavior to test:** shared command tests run through in-memory adapters; server adapters verify persistence laws.
- **Server authority:** authentication, membership resolution, authorization, transactions, database constraints, and side effects stay in the server shell. No client-provided scope or role is a security control.
- **Clear recovery:** typed domain errors distinguish expected business rejection from malformed input and infrastructure failure.
- **Local changes:** database and transport details remain in their adapters. Changing Drizzle or RPC does not spread through entity rules and command interfaces.

This structure does not require a command bus, Event Sourcing, a generic repository, separate databases for reads and writes, an optimistic runtime, or an offline queue.

## Design checks

Before adding an abstraction, ask:

1. Is this a capability behavior, a runtime concern, or a storage detail?
2. Does the rule need only entity state, current persisted facts, or trusted request context?
3. Is a future second adapter concrete enough to justify preserving this repository seam, and do module contract tests state its laws?
4. Which caller-friendly payload belongs to this runtime or protocol, and which defaults must command materialization normalize?
5. Is the proposed interface semantic and small, or does it expose patches, rows, and plumbing to callers?

Prefer explicit named operations and narrow ports. Add a new seam only when behavior genuinely varies across it.
