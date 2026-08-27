# Explicit owner-scope reference projects

## Scope

Examples of code that keeps a resource-selection or ownership constraint separate from the ordinary command/input, assessed for Recount's member-scoped Time Record commands.

## OpenCode: PTY ticket binding

[OpenCode's `PtyTicket`](https://github.com/anomalyco/opencode/blob/e4745b36b54cb317cc24f083f2105cac028d49eb/packages/opencode/src/pty/ticket.ts) defines a `Scope` value with `ptyID`, optional `directory`, and optional `workspaceID`. Its `issue(input: Scope)` stores that scope with a ticket, and `consume(input: Scope & { ticket })` accepts the ticket only when all scope fields match.

This is the closest small example of Recount's proposed shape: a value is persisted with an ownership/binding fact, while each sensitive operation separately supplies the scope that constrains which stored value it can consume. It is a ticket-binding module, not an authorization model.

OpenCode's console package is a useful contrast: its [Key module](https://github.com/anomalyco/opencode/blob/e4745b36b54cb317cc24f083f2105cac028d49eb/packages/console/core/src/key.ts) reads `Actor.workspace()`, `Actor.userID()`, and role from ambient context and adds predicates to each query. That suits a server-only console, but is not a portable shared command-module interface.

## Executor: explicit owner-policy context

[Executor's `ExecutorOwnerPolicyContext`](https://github.com/UsefulSoftwareCo/executor/blob/7c12aeea390225291ce4c97865b392237ee7934d/packages/core/sdk/src/owner-policy.ts) separates `tenant`, acting `subject`, read `reach`, and write permission. Its storage policy requires this context, constrains visibility to the bound owner partition, and rejects writes that target a different tenant or subject.

[Its scoped-executor factory](https://github.com/UsefulSoftwareCo/executor/blob/7c12aeea390225291ce4c97865b392237ee7934d/packages/core/api/src/server/scoped-executor.ts) describes the same design as binding the executor to `{ tenant, subject }`, replacing a previous scope stack. It turns the explicit context into a scoped database handle, so it resembles Recount's possible `repository.forScope(scope)` design rather than passing `{ scope, command }` to every call.

This supports the principle that persisted ownership and execution scope are separate facts. Its extra axes answer Executor's concrete platform needs and should not be copied into Recount before comparable requirements exist.

## Hazel: authority and resource selection are separate

[Hazel's `OrgResolver`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/services/org-resolver.ts) takes an explicit organization ID and required API permission, then reads the current actor from context and resolves membership and role grants. This is not a row-owner scope pattern, but it demonstrates the relevant separation: resource selection is explicit; actor authority is resolved separately.

## Recount implication

`TimeRecordScope = { workspaceMemberId }` can be a small, explicit record-selection constraint beside a TimeTracking command. The server adapter combines it with ambient trusted Workspace context for database tenancy; a future single-workspace local adapter only needs the member constraint. Actor authorization remains an operation-layer concern.
