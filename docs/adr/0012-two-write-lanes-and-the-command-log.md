---
status: accepted
---

# Two write lanes and the Command Log

Recount uses two write lanes, decided by one rule: **a Sync Command is one a client can apply to its own rows offline; anything the server alone can do is an Action.**

- **Sync Commands** change synced Workspace rows without secrets, external provider calls, mail or expiring URLs. Clients send them through `sync/push`. The server logs and applies each Sync Command in one locked transaction.
- **Action RPCs** run server-only workflows: external provider calls, secrets, mail delivery, signed upload URLs, Workspace membership and invitation authority (which owns active access and user accounts), and `UserActor` commands outside a Workspace. Each Action RPC takes one Command and returns its typed result or domain error directly.

The log records intent, not previous state. It is neither the current-data source of truth nor sufficient for undo or field history. The log holds every Sync Command, including data some roles must not see, such as rates. A reader of the log shows each entry only to roles that may see its data ([ADR-0013](0013-workspace-permissions.md)).

## Command identity and execution

- Keep Sync Commands, domain Operations and repository ports runtime-agnostic. Future client adapters must preserve lookup, ownership, atomicity and rollback guarantees. The server stays authoritative.
- Generate `commandId` and all entity IDs and times before sending. A complete Command gives retries and future optimistic execution the same input. Never regenerate these values during server application.
- Name targets by entity ID, not a mutable query such as "the latest entry".
- A `WorkspaceCommand` declares its lane, `sync` or `action`. Only a `sync` Command enters the [Sync Command registry](../../packages/domain/AGENTS.md), and only an `action` Command gets an Action RPC.
- Each lane has one entry that applies a Command by its tag: `SyncCommandOperations` for Sync Commands, behind `CommandDispatcher` and `CommandCoordinator`, and [`ActionCommandOperations`](../../packages/runtime-server/src/action/action-command-operations.ts) for Actions. Each capability's Operations are keyed by the tags of its Commands, and nobody calls an Operation by name. A User Command lives in `user-commands.ts` and runs through its own service.
- A Command is its tag and its fields. [`SyncCommandEnvelope`](../../packages/domain/src/sync/sync-command.ts) (`commandId`, later `deviceId` and `deviceSeq`) wraps a Sync Command and is made by whoever delivers it: the client's outbox, or `CommandCoordinator` for a Sync Command that a server workflow runs. Delivery metadata never collides with a Command's fields.
- Commands declare their possible rejections, including authorization when policy can refuse the action. A Workspace Command's `rejection` is what a `Rejected` outcome carries; its `error` adds `WorkspaceAccessDeniedError` and `WorkspaceBusyError`, which a direct caller can also get. A User Command whose Operation opens a Workspace transaction lists `WorkspaceBusyError` in its rejections.
- A Command declares its `success`: what its Operation returns when the Command applies. A `Duplicate` has no result. A surface that must answer a retry with the result stores the encoded result with the log entry, in the change that adds that surface.
- Keep caller, role and Workspace authority outside the Command ([ADR-0005](0005-request-scoped-workspace-execution.md)). Both lanes open `WorkspaceActor` transactions through [`WorkspaceTransaction`](../../packages/runtime-server/src/execution/workspace-transaction.ts), which takes the Workspace advisory lock and verifies that the caller's active membership and role still match the resolved `WorkspaceActor`. If the member was suspended or removed, the call fails with `WorkspaceAccessDeniedError`. If their role changed mid-request or any lock wait inside the transaction hits `lock_timeout`, the call fails with retryable `WorkspaceBusyError`.

Deduplicate Sync Commands by Workspace and Command ID. When a Command ID is already in the log of the Workspace, PostgreSQL compares the acting member and Command tag. A matching replay returns `Duplicate`. A different member or tag logs a warning and returns `Conflict`. Serialize Workspace writes through commit so log order matches commit order. Every transaction that changes Workspace data takes that write order first, including coordinators. Repositories take no row locks, so no lock-order deadlock exists.

A rejection rolls back only that Command, not earlier or later Commands in a push batch. An unexpected defect, `WorkspaceAccessDeniedError`, or `WorkspaceBusyError` fails the push request (earlier `Applied` Commands stay committed and answer `Duplicate` on retry). Sparse updates use last-arrival-wins per changed field, without an expected version.

[`@recount/protocol/rpc/sync`](../../packages/protocol/src/rpc/sync.ts) owns `CommandOutcome` (`Applied`, `Duplicate`, `Rejected`, `Conflict`) and `UnknownRejection`, [`@recount/domain/sync`](../../packages/domain/src/sync/sync-command.ts) owns `SyncCommand` and `SyncCommandEnvelope`, and the client outbox owns [`CommandConflictError`](../../packages/app-ui/src/sync/command-conflict-error.ts). In runtime-server, [`WorkspaceTransaction`](../../packages/runtime-server/src/execution/workspace-transaction.ts) is the Workspace transaction runner for a `WorkspaceActor`, [`CommandDispatcher`](../../packages/runtime-server/src/sync/command-dispatcher.ts) pushes individual Sync Commands for `sync/push`, [`CommandCoordinator`](../../packages/runtime-server/src/sync/command-coordinator.ts) runs all-or-nothing coordinator workflows (such as Imports) inside one locked transaction where any nested rejection is a defect, and [`CommandLog`](../../packages/runtime-server/src/sync/command-log.ts) persists and deduplicates entries in PostgreSQL. The [Transaction adapter](../../packages/db/src/transaction.pg.ts) sets `lock_timeout` (`2s` per Command) and `statement_timeout` (`30s`), takes the write order, and maps lock timeouts (`55P03`) to `WorkspaceBusyError`. [Architecture](../architecture.md#write-path) describes the current execution path.

## Saves across owners

An edit page saves with one push that holds one Sync Command for each owner whose fields changed. A save that changes nothing pushes nothing. The Project page pushes `UpdateProject` and, when the rate changed, `SetHourlyRate`. Each Command applies on its own, so a save across owners is not atomic. This is correct while no rule spans the owners: a Project and its rate are valid in every combination, so a partial save leaves consistent data, and the UI reports the first non-success outcome in order.

## Delivery

Send one push at a time per Workspace, in order. A slow push in one Workspace does not block pushes in another Workspace. Retry unknown transport outcomes, server `500` responses, `WorkspaceBusyError` and timeouts with the same Commands before sending the next push of that Workspace. Non-transport client errors, `WorkspaceAccessDeniedError`, known rejections, `UnknownRejection` and `Conflict` outcomes do not retry. Every push refreshes the Workspace's queries once it finishes or fails.

The current [outbox](../../packages/app-ui/src/sync/command-outbox.ts) holds Commands in memory with timeout and retry limits, so bounded retries cannot guarantee recovery after failure or restart. After retries are exhausted, another user submission creates a new Command.

## Wire compatibility

The sync contract uses domain Command and rejection schemas directly. Unrecognized future rejection tags decode to `UnknownRejection`, so a newer server can add a rejection without breaking batch decoding on older clients. Other RPCs build their responses from the same domain schemas and return domain errors directly, so their tags and fields are wire contracts too. After the first desktop release, treat Command tags (`<capability>/<Verb><Entity>`) and declared rejection sets as wire contracts. Keep existing tags stable and rejection sets additive. When meaning changes incompatibly, add a tag and retain the old case until no supported build sends it.

Each desktop build sends its version. Raising the server's minimum retires unsupported cases or faulty builds. Reject outdated builds with HTTP 426 before decoding, so removed payloads still receive one clear upgrade response. The app shows an update screen and stops retries. Browsers run the current deployment and send no version. The response deliberately omits `Upgrade`: an app version is not a transport protocol.

The [wire contract test](../../packages/protocol/tests/wire-contract.test.ts) records sharded [JSON Schema snapshots](../../packages/protocol/tests/snapshots) for each RPC group, both as sent and with decoder rules, and fails on stale snapshot files. A contract change shows as a snapshot diff in review. [CI](../../.github/workflows/wire.yml) runs it on every pull request. JSON Schema omits BigDecimal and whole-struct checks, such as amount limits and the Time Entry interval. Before the first desktop release, keep the snapshots of the oldest supported build, add payload fixtures captured from that build, and reject removed RPCs, narrower inputs and success or error responses that the build cannot decode.

## Commands that run Commands

A server coordinator may dispatch Sync Commands through `CommandCoordinator` when its workflow spans owners or external reads. Imports read external records outside the lock, then plan from current Client and Project Links and apply the entire Import inside one all-or-nothing `CommandCoordinator.withTransaction` scope. While an Import holds the Workspace lock, concurrent writes wait up to `lock_timeout` (`2s`) and retry on `WorkspaceBusyError`. The log holds the dispatched Sync Commands (`CreateClient`, `CreateProject`), while external Client and Project Links are written in the same transaction through server-only `LinkOperations`, and the outer Import Command is never logged because it carries provider credentials.

## Deferred work

Future clients hold local rows rather than replaying the log. Row changes carrying a Command ID can confirm optimistic results. The server's `seq` orders the log, not client reads. The row feed, `sync/pull`, persistent outbox, optimistic apply, Action idempotency keys, log retention and an audit log for Action RPCs remain outside this decision.
