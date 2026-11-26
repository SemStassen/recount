---
status: accepted
---

# Two write lanes and the Command Log

Recount uses two write lanes, decided by one rule: **a Sync Command is one a client can apply to its own rows offline; anything the server alone can do is an Action.**

- **Sync Commands** change synced Workspace rows without secrets, external provider calls, mail or expiring URLs. Clients send them through `sync/push` in groups. The server logs and applies each group of Sync Commands in one locked transaction.
- **Action RPCs** run server-only workflows that change Workspace data: external provider calls, secrets, mail delivery, signed upload URLs, and Workspace membership and invitation authority (which owns active access and user accounts). Each Action RPC takes one Command in an envelope and returns its typed result or domain error directly. The server logs and applies each Action in one locked transaction, as it does a Sync Command.
- **User Command RPCs** run `UserActor` Commands outside a Workspace. They take the bare Command and are not logged.

A Command changes Workspace data. A Workspace RPC that changes none, such as `support/send-message`, which mails a support message, is not a Command: it has no envelope, enters no log, and the client does not retry it.

The log records intent, not previous state. It is neither the current-data source of truth nor sufficient for undo or field history. The log holds every Workspace Command of both lanes, including data some roles must not see, such as rates. A reader of the log shows each entry only to roles that may see its data ([ADR-0013](0013-workspace-permissions.md)).

## Command identity and execution

- Keep Sync Commands, domain Operations and repository ports runtime-agnostic. Future client adapters must preserve lookup, ownership, atomicity and rollback guarantees. The server stays authoritative.
- Generate `commandId` and all entity IDs and times before sending. A complete Command gives retries and future optimistic execution the same input. Never regenerate these values during server application.
- Name targets by entity ID, not a mutable query such as "the latest entry".
- A `WorkspaceCommand` declares its lane, `sync` or `action`. Only a `sync` Command enters the [Sync Command registry](../../packages/domain/AGENTS.md), and only an `action` Command gets an Action RPC.
- Every Workspace Command of either lane enters through one door, [`CommandDispatcher`](../../packages/runtime-server/src/command/command-dispatcher.ts). It applies a group of Sync Commands (`dispatchGroup`) through `SyncCommandOperations`, and `dispatch` applies one Sync Command as a group of one through the same code. It applies an Action through the Action Operations of its capability, each looked up by tag in [`commandCatalogue`](../../packages/domain/src/command/command.ts). Each capability's Operations are keyed by the tags of its Commands, and nobody calls an Operation by name. A User Command has its own door, [`UserCommandDispatcher`](../../packages/runtime-server/src/command/user-command-dispatcher.ts), which runs it by tag through the User Operations of its capability. It has no envelope and enters no Command Log.
- A Command is its tag and its fields. [`CommandEnvelope`](../../packages/domain/src/command/command.ts) (`commandId`, later `deviceId` and `deviceSeq`) wraps a Command of either lane and is made by whoever delivers it, always with `makeCommandEnvelope`, the only maker of a Command ID: the client's outbox for a push, `WorkspaceCommands` for an Action, or the dispatcher for a Sync Command that an Action dispatches. The client makes one envelope for each Command of a `mutate` call and sends the same envelopes on every retry. Delivery metadata never collides with a Command's fields.
- An Action runs in two phases, which [`makeActionOperation`](../../packages/runtime-server/src/command/action-operation.ts) builds after it checks the Command's access. `prepare` runs before and outside the Workspace transaction, for slow reads. `prepare` only reads, external reads included, and must be safe to run more than once. `apply` runs inside the transaction, may dispatch the Sync Commands its permissions cover, and registers work such as mail with `afterCommit`. That work runs at most once, after the transaction commits, and never on a replay. A crash between the commit and the work loses the work, and a retry then answers with the stored result. A failure of the work is logged and does not fail the Command.
- Commands declare their possible rejections, including authorization when policy can refuse the action. A Workspace Command's `rejection` is what a `Rejected` outcome carries; its `error` adds `WorkspaceAccessDeniedError`, `WorkspaceBusyError` and `CommandConflictError`, which a direct caller can also get. A User Command whose Operation opens a Workspace transaction lists `WorkspaceBusyError` in its rejections.
- A Command declares its `success`: what its Operation returns when the Command applies. The result of a Command is what the log stores: the dispatcher encodes the Operation's return with `success`, stores it, and answers the first call with that value decoded again, so a field that `success` does not declare never leaves the server, and the first call and every replay answer with the same value. A replay decodes the stored result with the current `success`, so after a release a Command's `success` and its stored encoding change only additively.
- Keep caller, role and Workspace authority outside the Command ([ADR-0005](0005-request-scoped-workspace-execution.md)). Both lanes open `WorkspaceActor` transactions through [`WorkspaceTransaction`](../../packages/runtime-server/src/execution/workspace-transaction.ts), which takes the Workspace advisory lock and verifies that the caller's active membership and role still match the resolved `WorkspaceActor`. If the member was suspended or removed, the call fails with `WorkspaceAccessDeniedError`. If their role changed mid-request or any lock wait inside the transaction hits `lock_timeout`, the call fails with retryable `WorkspaceBusyError`.

A log entry holds the Command, the acting member, how the actor reached the server (`via`: today always its Session, with the desktop build that sent the request, or null for a browser), and the encoded result. Before it stores the Command, [`CommandLog`](../../packages/runtime-server/src/command/command-log.ts) finds every `Redacted` value in the decoded Command, such as provider credentials, and replaces each encoded value that equals one of their plaintexts with `"<redacted>"`. If a plaintext is still in the JSON to store, for example because an encoding folds it into a longer string, the append dies. Redaction thus fails closed and depends on no schema shape.

Deduplicate Commands by Workspace and Command ID. When a Command ID is already in the log of the Workspace, the entry is a replay if the same member sent it under the same tag, and the dispatcher answers with the stored result without running anything again, `prepare` and the access check included. A replay does not check access again, because the same member gets their own earlier answer. A different member or tag logs a warning and fails with `CommandConflictError`. The payload is not compared: a change to how a Command encodes would otherwise turn a retry that spans a deploy into a false conflict. Serialize Workspace writes through commit so log order matches commit order. Every transaction that changes Workspace data takes that write order first. Repositories take no row locks, so no lock-order deadlock exists.

Known limits follow. Two deliveries of the same envelope that arrive at the same time can both run `prepare` before either applies, because only `apply` runs under the Workspace lock; this is why `prepare` only reads. The result of `file/CreateFile`, a short-lived signed upload URL, is stored in the log like any result, and a replay after it expires answers with the expired URL. A replay of `workspace-member/LeaveWorkspace` after a lost response fails at actor resolution, because the member is no longer active.

Sparse updates use last-arrival-wins per changed field, without an expected version.

[`@recount/protocol/rpc/sync`](../../packages/protocol/src/rpc/sync.ts) owns `CommandOutcome` (`Applied`, `Rejected`, `Conflict`, `NotApplied`) and `UnknownRejection`, [`@recount/domain/sync`](../../packages/domain/src/sync/sync-command.ts) owns `SyncCommand`, [`@recount/domain/command`](../../packages/domain/src/command/command.ts) owns `CatalogueCommand`, `commandCatalogue` and `CommandEnvelope`, and [`@recount/kernel`](../../packages/kernel/src/command.ts) owns `CommandConflictError`. In runtime-server, [`WorkspaceTransaction`](../../packages/runtime-server/src/execution/workspace-transaction.ts) is the Workspace transaction runner for a `WorkspaceActor`, and only `CommandDispatcher` opens it. [`CommandLog`](../../packages/runtime-server/src/command/command-log.ts) persists and deduplicates entries in PostgreSQL. The [Transaction adapter](../../packages/db/src/transaction.pg.ts) sets `lock_timeout` (`2s` for each lock wait) and `statement_timeout` (`30s`), takes the write order, and maps lock timeouts (`55P03`) to `WorkspaceBusyError`. [Architecture](../architecture.md#write-path) describes the current execution path.

## Groups and outcomes

A push holds an ordered list of groups. A group is a non-empty ordered list of Sync Command envelopes. The server applies each group in one Workspace transaction under one lock, in push order, so the Commands of a group apply all or none. One Command is a group of one, so every push takes the same path. A push holds at most 100 Commands across all its groups, and a larger push fails to decode.

The response holds one outcome for each pushed Command, in push order:

- `Applied` carries the `commandId`, the Command's tag and its `result`, typed by the Command's `success`. The wire contract records the result of each tag. A replay answers `Applied` with the stored result.
- `Rejected` carries the Command's declared rejection, or `UnknownRejection`.
- `Conflict` marks a reused `commandId` whose member or tag differs from the logged entry.
- `NotApplied` marks a Command whose group did not apply because another Command of the group was rejected or conflicted.

The server stops a group at its first Command that is rejected or conflicts, and rolls the transaction back. It answers that Command with its own outcome, and every other Command of the group, before and after it, with `NotApplied`. No Command of the group enters the log, because the log insert shares the transaction. Groups are independent: a group that does not apply does not stop the groups after it. An unexpected defect, `WorkspaceAccessDeniedError` or `WorkspaceBusyError` fails the push request. The groups before it stay committed and answer `Applied` again on retry.

Idempotency stays per Command. Inside a group, the dispatcher finds, applies and appends each Command under its own `commandId`. A retried group whose Commands are all logged answers each Command `Applied` with its stored result. A group is atomic, so its Commands are all logged or none. If a client sends the same envelopes in other groups, a logged Command replays and an unlogged one applies, which is correct.

A caller may rely on these facts:

- The Commands of one group apply together or not at all.
- The groups of a Workspace apply in the order that its client sends them.
- An `Applied` result is the value that the log stores, and every replay answers with the same value.

A screen does not wait for this answer to show what a Sync Command changes, because Sync Commands will apply optimistically on the client later.

An edit page saves with one group that holds one Sync Command for each owner whose fields changed. A save that changes nothing pushes nothing. The Project page pushes `UpdateProject` and, when they changed, `SetHourlyRate` and `SetProjectBudget`. A rejection of one Command leaves every owner unchanged, and the UI reports that rejection.

## Delivery

Send one push at a time per Workspace, in order. The outbox sends the Commands of one `mutate` call as one group in one push. A slow push in one Workspace does not block pushes in another Workspace. Retry unknown transport outcomes, server `500` responses, `WorkspaceBusyError` and timeouts with the same envelopes in the same groups before sending the next push of that Workspace. An Action retries on the same failures with the same envelope. Non-transport client errors, `WorkspaceAccessDeniedError`, known rejections, `UnknownRejection` and `Conflict` outcomes do not retry. Every push refreshes the Workspace's queries once it finishes or fails. `mutate` answers with the result of each Command of its group, or fails with the failure of the Command that stopped the group: its rejection, `UnknownRejection` or `CommandConflictError`. `NotApplied` never surfaces on its own.

The current [outbox](../../packages/app-ui/src/sync/command-outbox.ts) holds Commands in memory with timeout and retry limits, so bounded retries cannot guarantee recovery after failure or restart. After retries are exhausted, another user submission creates a new Command.

## Wire compatibility

The sync contract uses domain Command and rejection schemas directly. Unrecognized future rejection tags decode to `UnknownRejection`, so a newer server can add a rejection without breaking the decoding of a push response on older clients. The `Applied` outcome carries each Command's result as its `success` encodes it, so `success` is a wire contract as well. Other RPCs build their responses from the same domain schemas and return domain errors directly, so their tags and fields are wire contracts too. After the first desktop release, treat Command tags (`<capability>/<Verb><Entity>`) and declared rejection sets as wire contracts. Keep existing tags stable and rejection sets additive. When meaning changes incompatibly, add a tag and retain the old case until no supported build sends it.

Each desktop build sends its version. Raising the server's minimum retires unsupported cases or faulty builds. Reject outdated builds with HTTP 426 before decoding, so removed payloads still receive one clear upgrade response. The app shows an update screen and stops retries. Browsers run the current deployment and send no version. The response deliberately omits `Upgrade`: an app version is not a transport protocol.

The [wire contract test](../../packages/protocol/tests/wire-contract.test.ts) records sharded [JSON Schema snapshots](../../packages/protocol/tests/snapshots) for each RPC group, both as sent and with decoder rules, and fails on stale snapshot files. A contract change shows as a snapshot diff in review. [CI](../../.github/workflows/wire.yml) runs it on every pull request. JSON Schema omits BigDecimal and whole-struct checks, such as amount limits and the Time Entry interval. Before the first desktop release, keep the snapshots of the oldest supported build, add payload fixtures captured from that build, and reject removed RPCs, narrower inputs and success or error responses that the build cannot decode.

## Commands that run Commands

An Action may dispatch Sync Commands from its `apply` when its workflow spans owners. The dispatch accepts only the Sync Commands that the Action's permissions cover, logs each one, and turns a nested rejection into a defect, so an Action cannot catch it and commit a logged but unapplied Command. Imports read external records in `prepare`, outside the lock, then plan from current Client and Project Links and apply the entire Import in `apply`, all or nothing. While an Import holds the Workspace lock, concurrent writes wait up to `lock_timeout` (`2s`) and retry on `WorkspaceBusyError`. The log holds the Import with its credentials redacted and the Sync Commands it dispatched (`CreateClient`, `CreateProject`). External Client and Project Links are written in the same transaction through the server-only `LinkOperations` of the connector capability, which are not logged.

## Adding a Command

- A Sync Command: export it with `lane: "sync"` from the capability's `sync-commands.ts`, which registers it in `SyncCommand`, and the compiler demands its Operation under its tag in the capability's domain Operations. `sync/push` and the dispatcher pick it up from the registry.
- An Action: export it with `lane: "action"` from the capability's `action-commands.ts`, which registers it in `ActionCommand`. The compiler then demands its Operation, built with `makeActionOperation`, under its tag in the capability's runtime-server Operations, which the dispatcher spreads. Its RPC is `actionRpc(command)`, whose payload is the envelope.
- A User Command: export it from the capability's `user-commands.ts`, which registers it in `UserCommands` ([`@recount/domain/user`](../../packages/domain/src/user/user-command.ts)). The compiler then demands its Operation, built with `makeUserOperation`, under its tag in the capability's `UserOperations`, which `UserCommandDispatcher` spreads. Its RPC is `userRpc(command)`, whose payload is the bare Command, and its handler is `userAction`.

Nothing else reaches an Operation. The tag-keyed Operations types give each Operation one parameter, the Command. `recount/import-ownership` lets only `src/command/`, the execution layers, the Sync Command registry and tests import a service that runs Commands (a runtime-server capability also imports its own), lets only `src/command/` and `src/execution/` import `WorkspaceTransaction`, and lets only `WorkspaceTransaction` and the two User Operations that lock a Workspace they find or create use the kernel `Transaction`. `recount/one-actor-per-file` keeps `UserActor` out of a file that reads `WorkspaceActor`. In app-ui, the `AppRpcClient` that atoms use has no RPC that carries a Workspace Command, so only `sync/` sends one.

## Deferred work

Future clients hold local rows rather than replaying the log. Row changes carrying a Command ID can confirm optimistic results. The server's `seq` orders the log, not client reads. The row feed, `sync/pull`, persistent outbox, optimistic apply and log retention remain outside this decision.
