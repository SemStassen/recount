# Module and Runtime Architecture

Recount has a functional core and an authoritative server shell. There is no optimistic client runtime.

```text
@recount/kernel
  ├─ @recount/modules/*     domain entities, commands, and command ports
  └─ @recount/protocol      browser-safe RPC contracts
             │
  @recount/runtime-server   database adapters and operations
             │
      @recount/backend      HTTP and RPC handlers
             │
        @recount/web        web application
```

Dependencies point inward. Modules do not depend on database, server, or transport code.

Pure schemas needed by both forms and server execution live in capability modules. The shared `Workspace`, `User`, and `LinearCredentialsValue` schemas define field validation; interface forms select their fields and type editable defaults with the form schema's `Encoded` type. Forms decode submitted values before invoking their transport. OTP rules remain local to the authentication UI. Protocol schemas remain independently owned, versioned wire contracts.

Sharing a schema does not move execution to the client. Workspace commands and operations, identity creation and updates, and integration provider calls remain in runtime-server. Credential redaction, encryption, persistence, authorization, and transactions remain server-owned. Server-only schemas stay with that runtime until another caller needs them.

## Commands

A Command represents caller intent that crosses a transport boundary or must later run in another runtime. A Command is server-only when the authoritative server is its only executor; place that Command with its server runtime. Protocol handlers materialize payloads with `Command.makeEffect`; command modules receive only materialized Commands. System-derived work constructs entities directly with `Entity.make`.

A capability command module holds a shared load-decide-write workflow only when another runtime needs to execute it. Its repository port contains only the reads and writes that workflow needs. UI reads belong to runtime query services. Do not create a Facade that only forwards to a repository.

## Server execution

Backend middleware authenticates the Session and resolves a trusted `WorkspaceActor`. Workspace RPC handlers use `withWorkspaceExecution` to provide a fresh, centrally composed `WorkspaceExecutionLayer` per invocation. The Layer exposes command handlers, operations, and queries; Workspace-bound repositories remain private dependencies. The wrapper preserves any additional handler dependencies for the caller to supply. Repositories retain the verified Workspace predicate; commands never receive caller-controlled authority or Workspace scope.

Execution scope follows authority, not capability names. Session-authorized operations such as creating a Workspace use application-composed operations and the current `SessionActor`; they do not require membership in an existing Workspace. Their cross-capability dependencies are wired in application composition. Database pools and encryption remain application-scoped.

Command Facades own the atomic scope of their workflows through the environment-agnostic `Transaction` port. Runtime adapters implement its transaction and rollback guarantees. Operations remain server-only when they orchestrate server-specific concerns. Protocol handlers decode payloads and map errors. Database adapters map database failures. Entities and transitions remain pure.

## Future client runtime

The existing Command and repository seams preserve an option for prediction. Do not add a client runtime until its authoritative read source, delivery and retry rules, reconciliation behavior, and queue durability choice are designed. See ADR-0003.

## Decisions

- [ADR-0001: Materialize commands at the transport boundary](adr/0001-materialize-commands-at-the-transport-boundary.md)
- [ADR-0002: Command-side repositories and runtime-owned reads](adr/0002-command-side-repositories-and-runtime-owned-reads.md)
- [ADR-0003: Defer the optimistic runtime](adr/0003-defer-optimistic-runtime-preserve-command-seam.md)
- [ADR-0004: Commands only at intent seams](adr/0004-command-applicability-and-schema-construction-vocabulary.md)
- [ADR-0005: Bind Workspace execution per request](adr/0005-request-scoped-workspace-execution.md)
- [ADR-0006: Command Facades own atomic workflow scope](adr/0006-command-facades-own-atomic-workflow-scope.md)
