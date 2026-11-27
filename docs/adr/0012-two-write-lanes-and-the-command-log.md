---
status: accepted
---

# Two write lanes and the Command Log

Recount uses two write lanes, decided by one rule: **a Sync Command is one a client can apply to its own rows offline; anything the server alone can do is an Action.**

- **Sync Commands** change synced Workspace rows without secrets, external provider calls, mail or expiring URLs. Clients send them through `sync/push`. The server logs and applies the Sync Commands of one push in one locked transaction.
- **Action RPCs** run server-only workflows that change Workspace data: external provider calls, secrets, mail delivery, signed upload URLs, and Workspace membership and invitation authority (which owns active access and user accounts). Each Action RPC takes one Command in an envelope and returns its typed result or domain error directly. The server logs and applies each Action in one locked transaction, as it does a Sync Command.

A Command is a change that a Workspace Member makes to the data of their Workspace. It has a lane, enters through the dispatcher under a `WorkspaceActor`, and enters the Command Log. Every other request is a plain RPC: its handler calls a named method of a Query or Operations service. A plain RPC has no envelope and enters no log, and the client does not send it again when its outcome is unknown. These are plain RPCs:

- A read.
- A Workspace RPC that changes no Workspace data, such as `support/send-message`, which mails a support message.
- A write that runs under a `UserActor` alone: `workspace/create`, `workspace-invitation/accept` and `identity/update-user-preferences`. Its caller has no membership for the dispatcher to check, or its data belongs to no Workspace. The server makes its ids.

The log records intent, not previous state. It is neither the current-data source of truth nor sufficient for undo or field history. The log holds every Workspace Command of both lanes, including data some roles must not see, such as rates. It holds no plain RPC. `workspace/create` and `workspace-invitation/accept` write Workspace data (the Workspace and its first member, or the invitation and the new membership), but their caller is not yet a member, so they leave no log entry. A reader of the log shows each entry only to roles that may see its data ([ADR-0013](0013-workspace-permissions.md)).

[Architecture](../architecture.md#write-path) names the modules and services of the current path, and how to add a Command.

## Command identity and execution

- Keep Sync Commands, domain Operations and repository ports runtime-agnostic. Future client adapters must preserve lookup, ownership, atomicity and rollback guarantees. The server stays authoritative.
- Generate `commandId` and all entity IDs and times before sending. A complete Command gives retries and future optimistic execution the same input. Never regenerate these values during server application.
- Name targets by entity ID, not a mutable query such as "the latest entry".
- A Workspace Command declares its lane, `sync` or `action`. Only a `sync` Command enters the Sync Command registry, and only an `action` Command gets an Action RPC.
- Every Workspace Command of either lane enters through one door, the Command dispatcher, which looks up its Operation by tag. Nobody calls an Operation by name.
- A Command is its tag and its fields. An envelope (`commandId`, later `deviceId` and `deviceSeq`) wraps a Workspace Command of either lane. Whoever delivers a Command makes its envelope once, and the envelope is the only source of a Command ID: the client for a `mutate` call, or the dispatcher for a Sync Command that an Action dispatches. A retry sends the same envelope. Delivery metadata never collides with a Command's fields.
- An Action runs in two phases. `prepare` runs before and outside the Workspace transaction, for slow reads. `prepare` only reads, external reads included, and must be safe to run more than once. `apply` runs inside the transaction, may dispatch the Sync Commands its permissions cover, and registers work such as mail to run after commit. That work runs at most once, after the transaction commits, and never on a replay. A crash between the commit and the work loses the work, and a retry then answers with the stored result. A failure of the work is logged and does not fail the Command.
- Commands declare their possible rejections, including authorization when policy can refuse the action. A Workspace Command's `rejection` is what a `Rejected` outcome carries; its `error` adds `WorkspaceAccessDeniedError`, `WorkspaceBusyError` and `CommandConflictError`, which a direct caller can also get. A plain RPC whose Operations method opens a Workspace transaction lists `WorkspaceBusyError` in its errors.
- A Command declares its `success`: what its Operation returns when the Command applies. The result of a Command is what the log stores: the dispatcher encodes the Operation's return with `success`, stores it, and answers the first call with that value decoded again, so a field that `success` does not declare never leaves the server, and the first call and every replay answer with the same value. A replay decodes the stored result with the current `success`, so after a release a Command's `success` and its stored encoding change only additively.
- Keep caller, role and Workspace authority outside the Command ([ADR-0005](0005-request-scoped-workspace-execution.md)). Both lanes open their Workspace transaction under the Workspace advisory lock, and verify that the caller's active membership and role still match the resolved `WorkspaceActor`. If the member was suspended or removed, the call fails with `WorkspaceAccessDeniedError`. If their role changed mid-request or any lock wait inside the transaction hits `lock_timeout` (`2s`), the call fails with retryable `WorkspaceBusyError`.

A log entry holds the Command, the acting member, how the actor reached the server (`via`: today always its Session, with the desktop build that sent the request, or null for a browser), and the encoded result. Before it stores the Command, the log finds every `Redacted` value in the decoded Command, such as provider credentials, and replaces each encoded value that equals one of their plaintexts with `"<redacted>"`. If a plaintext is still in a string value of the JSON to store, for example because an encoding folds it into a longer string, or a secret is not a string, the append dies. Key names are not values, so a short plaintext that a key name also holds does not stop the append. An empty plaintext hides nothing. Redaction thus fails closed and depends on no schema shape.

Deduplicate Commands by Workspace and Command ID. When a Command ID is already in the log of the Workspace, the entry is a replay if the same member sent it under the same tag, and the dispatcher answers with the stored result without running anything again, `prepare` and the access check included. A replay does not check access again, because the same member gets their own earlier answer. A different member or tag logs a warning and fails with `CommandConflictError`. The payload is not compared: a change to how a Command encodes would otherwise turn a retry that spans a deploy into a false conflict. Serialize Workspace writes through commit so log order matches commit order. Every transaction that changes Workspace data takes that write order first. Repositories take no row locks, so no lock-order deadlock exists.

Known limits follow. Two deliveries of the same envelope that arrive at the same time can both run `prepare` before either applies, because only `apply` runs under the Workspace lock; this is why `prepare` only reads. The result of `file/CreateFile`, a short-lived signed upload URL, is stored in the log like any result, and a replay after it expires answers with the expired URL. A replay of `workspace-member/LeaveWorkspace` after a lost response fails at actor resolution, because the member is no longer active.

Sparse updates use last-arrival-wins per changed field, without an expected version.

## Pushes and outcomes

A push is one group: a non-empty ordered list of at most 100 Sync Command envelopes, each with its own `commandId`. The server applies the group in one Workspace transaction under one lock, so its Commands apply all or none. One Command is a group of one, so every push takes the same path. A push that holds more Commands, or one `commandId` twice, fails to decode.

The response holds one outcome for each pushed Command, in push order:

- `Applied` carries the `commandId`, the Command's tag and its `result`, typed by the Command's `success`. The wire contract records the result of each tag. A replay answers `Applied` with the stored result.
- `Rejected` carries the Command's declared rejection, `CommandConflictError` for a reused `commandId` whose member or tag differs from the logged entry, or `UnknownRejection`.
- `NotApplied` marks every other Command of a push that a `Rejected` Command stopped.

The server stops a push at its first `Rejected` Command and rolls the transaction back. It answers every other Command of the push, before and after it, with `NotApplied`. No Command of the push enters the log, because the log insert shares the transaction. An unexpected defect, `WorkspaceAccessDeniedError` or `WorkspaceBusyError` fails the push request, and nothing of the push commits.

Idempotency stays per Command. Inside a push, the dispatcher finds, applies and appends each Command under its own `commandId`. A retried push whose Commands are all logged answers each Command `Applied` with its stored result. A Command that an earlier push logged answers `NotApplied` when another Command of a later push stops that push, although it applied before. The client sends the envelopes of a `mutate` call only together, in one push, so their Commands are all logged or none, and it never meets that case.

A caller may rely on these facts:

- The Commands of one push apply together or not at all.
- The pushes of a Workspace apply in the order that its client sends them.
- An `Applied` result is the value that the log stores, and every replay answers with the same value.

A screen does not wait for this answer to show what a Sync Command changes, because Sync Commands will apply optimistically on the client later.

An edit page saves with one push that holds one Sync Command for each owner whose fields changed. A save that changes nothing pushes nothing. The Project page pushes `UpdateProject` and, when they changed, `SetHourlyRate` and `SetProjectBudget`. A rejection of one Command leaves every owner unchanged, and the UI reports that rejection.

## Delivery

Send one push at a time per Workspace, in order. The client sends the Commands of one `mutate` call as one push. A slow push in one Workspace does not block pushes in another Workspace. Retry unknown transport outcomes, server `500` responses, any HTTP `5xx` status, such as a gateway's `502`, `WorkspaceBusyError` and timeouts with the same envelopes before sending the next push of that Workspace. An Action retries on the same failures with the same envelope. Each attempt of either lane has a timeout, so a request that hangs counts as an unknown outcome; an Action's timeout is longer, because an Import reads external systems in its `prepare`. Non-transport client errors, `WorkspaceAccessDeniedError`, known rejections, `UnknownRejection` and `CommandConflictError` do not retry. Every push refreshes the Workspace's queries once it finishes or fails. `mutate` answers with the result of each Command of its push, or fails with the failure of the Command that stopped the push: its rejection, `UnknownRejection` or `CommandConflictError`. `NotApplied` never surfaces on its own.

A plain RPC that writes has no envelope, so the server cannot answer a replay. The client sends it again only after `WorkspaceBusyError`, which the server answers before it applies anything (`rpcMutation`).

The current outbox holds Commands in memory with timeout and retry limits, so bounded retries cannot guarantee recovery after failure or restart. After retries are exhausted, another user submission creates a new Command.

## Wire compatibility

The sync contract uses domain Command and rejection schemas directly. Unrecognized future rejection tags decode to `UnknownRejection`, so a newer server can add a rejection to a Sync Command without breaking the decoding of a push response on older clients. Only `sync/push` has `UnknownRejection`: an Action RPC returns its domain error directly, so an older client fails to decode a rejection that a later release adds to an Action, and the rule below on rejection sets owns that case. The `Applied` outcome carries each Command's result as its `success` encodes it, so `success` is a wire contract as well. Other RPCs build their responses from the same domain schemas and return domain errors directly, so their tags and fields are wire contracts too. After the first desktop release, treat Command tags (`<capability>/<Verb><Entity>`) and declared rejection sets as wire contracts. A plain RPC is tagged `<capability>/<verb-noun>` in kebab-case with the same capability prefix, such as `workspace/create`. Keep existing tags stable and rejection sets additive. When meaning changes incompatibly, add a tag and retain the old case until no supported build sends it.

Each desktop build sends its version. Raising the server's minimum retires unsupported cases or faulty builds. Reject outdated builds with HTTP 426 before decoding, so removed payloads still receive one clear upgrade response. The app shows an update screen and stops retries. Browsers run the current deployment and send no version. The response deliberately omits `Upgrade`: an app version is not a transport protocol.

The [wire contract test](../../packages/protocol/tests/wire-contract.test.ts) records sharded [JSON Schema snapshots](../../packages/protocol/tests/snapshots) for each RPC group, both as sent and with decoder rules, and fails on stale snapshot files. A contract change shows as a snapshot diff in review. [CI](../../.github/workflows/wire.yml) runs it on every pull request. JSON Schema omits BigDecimal and whole-struct checks, such as amount limits, the Time Entry interval and the unique `commandId`s of a push. Before the first desktop release, keep the snapshots of the oldest supported build, add payload fixtures captured from that build, and reject removed RPCs, narrower inputs and success or error responses that the build cannot decode.

## Commands that run Commands

An Action may dispatch Sync Commands from its `apply` when its workflow spans owners. The dispatch accepts only the Sync Commands that the Action's permissions cover, logs each one, and turns a nested rejection into a defect, so an Action cannot catch it and commit a logged but unapplied Command. Imports read external records in `prepare`, outside the lock, then plan from current Client and Project Links and apply the entire Import in `apply`, all or nothing. While an Import holds the Workspace lock, concurrent writes wait up to `lock_timeout` (`2s`) and retry on `WorkspaceBusyError`. The log holds the Import with its credentials redacted and the Sync Commands it dispatched (`CreateClient`, `CreateProject`). External Client and Project Links are written in the same transaction through the server-only `LinkOperations` of the connector capability, which are not logged.

## Deferred work

Future clients hold local rows rather than replaying the log. Row changes carrying a Command ID can confirm optimistic results. The server's `seq` orders the log, not client reads. The row feed, `sync/pull`, persistent outbox, optimistic apply, batching several `mutate` calls into one request, and log retention remain outside this decision.
