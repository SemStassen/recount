# Module and Runtime Architecture

This is the short guide to Recount's target write architecture. It explains where code belongs and why the client can predict mutations while the server remains authoritative. For the full decision record, see [Shared Domain Modules and Optimistic Runtimes](./shared-core-architecture.md).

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
              ┌───────────────┴────────────────┐
              │                                │
 @recount/runtime-client              @recount/runtime-server
 optimistic state and transport       database adapters and operations
              ▲                                ▲
              │                                │
          interface                         backend adapters
```

Dependencies point inward. A module may use `@recount/kernel`, but not a client, server, database, or transport package. Client and server runtimes may use modules and protocol. This lets the business behavior remain usable in both runtimes without giving shared code access to browser or server infrastructure.

## What a capability module contains

A package under `packages/modules/*` represents a business capability, such as Project, TimeTracking, Workspace Member, or Identity. It is not a package per database table or CRUD endpoint.

A typical capability has these parts:

| Part | Responsibility |
| --- | --- |
| Entity and primitives | Describe valid state and pure transitions. `Project`, `createProject`, and `updateProject` are examples. |
| Named operation contracts | Describe caller intent. An operation has a strict `Command`; it has a separate `Input` only when constructing the command changes its shape. |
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
| A local prediction must be queued, rolled back, confirmed, or reconciled | Client runtime |
| HTTP/RPC extraction and wire error projection | Protocol adapter |

Repositories do not accept generic `Partial<Entity>` values. A domain workflow either supplies a materialized entity or accepted patch, or it uses a named narrow persistence operation when the application owns only a projection of an external record. For example, Better Auth owns the full session record, so setting `lastActiveWorkspaceId` should be a specific session persistence operation, not a generic session patch.

## Input, command, and scope

`Input` is the caller-friendly form. It may omit an ID that the first-party client will generate. `Command` is the stable, complete business intent used for prediction and transport.

```text
Input { name }
  -> construct once
Command { id, name }
```

A command contains caller intent only. It does not contain trusted user identity, Workspace role, or server-derived ownership. The server derives those facts from authenticated request context. The client runtime captures its Workspace scope when it is created and passes it explicitly to its local adapter.

Only split `Input` and `Command` when construction genuinely changes the shape. Updates whose caller input is already complete normally expose only `Command`.

## One mutation in both runtimes

A Project create illustrates the split.

```text
Client
  unknown UI value
  -> decode Input
  -> materialize one Command with a stable Project ID
  -> run ProjectCommands against an in-memory repository adapter
  -> show the provisional result
  -> send that same Command

Server
  -> decode the Command again
  -> authenticate the Session and resolve Workspace membership
  -> authorize the operation
  -> open a database transaction
  -> run ProjectCommands against a Postgres repository adapter
  -> commit and return the authoritative Project

Client
  -> confirm or replace the provisional result on success
  -> remove or correct it on authoritative failure
```

The command module is shared when its repository port has laws that both the in-memory and Postgres adapters can satisfy. The adapters provide different facts, but the capability operation uses the same rules against those facts.

The server deliberately re-evaluates every command. It may reject a mutation that the client predicted because the client has stale data, a concurrent write won, membership changed, or authorization fails. The client may also be unable to predict a state-dependent command. It still delivers a well-formed command, because only the server decides acceptance.

## What this buys us

- **Fast UI:** the client can apply an immediate, best-effort prediction without waiting for a round trip.
- **Stable intent:** generated IDs and other caller-intent facts are materialized once, so prediction, delivery retry, and future durable queueing refer to the same requested change.
- **One behavior to test:** shared command tests run through in-memory adapters; adapter contract tests verify that local and authoritative persistence satisfy the same required laws.
- **Server authority:** authentication, membership resolution, authorization, transactions, database constraints, and side effects stay in the server shell. No client-provided scope or role is a security control.
- **Clear recovery:** typed domain errors distinguish expected business rejection from malformed input and infrastructure failure, so the client can reconcile instead of guessing.
- **Local changes:** database and transport details remain in their adapters. Changing Drizzle, RPC, or local state does not spread through entity rules and command interfaces.

This structure does **not** promise that client and server always produce the same result. Prediction is provisional; the authoritative committed server result is the success condition. It also does not require a command bus, Event Sourcing, a generic repository, separate databases for reads and writes, or an offline queue.

## Design checks

Before adding an abstraction, ask:

1. Is this a capability behavior, a runtime concern, or a storage detail?
2. Does the rule need only entity state, current persisted facts, or trusted request context?
3. Can the client and server adapters truthfully satisfy the same repository contract?
4. Does a distinct `Input` shape exist, or is `Command` sufficient?
5. Is the proposed interface semantic and small, or does it expose patches, rows, and plumbing to callers?

Prefer explicit named operations and narrow ports. Add a new seam only when behavior genuinely varies across it.
