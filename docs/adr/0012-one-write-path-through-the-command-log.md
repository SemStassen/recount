---
status: accepted
---

# One write path through the Command Log

Every Workspace Command goes through `sync/push` and the dispatcher, also one that only the server can apply, such as an invitation, an Import or a support message. Apply each Command and append its log row in one transaction, so no Workspace write escapes the log and every one is idempotent by its Command id. Only User Commands, which change no Workspace (creating one, accepting an invitation, User Preferences), have RPCs of their own. This replaces per-action write RPCs and duplicate protocol Command schemas.

Linear and Notion work the same way: one mutation path that every write takes, with a client-made id that makes a retry safe, instead of a set of endpoints that each guard against repeats on their own.

The log records intent, not previous state. It is neither the current-data source of truth nor sufficient for undo or field history. The log holds every Command, including data some roles must not see, such as rates. A reader of the log shows each entry only to roles that may see its data ([ADR-0013](0013-workspace-permissions.md)).

## Command identity and execution

- Keep Commands, Operations and repository ports runtime-agnostic. Future client adapters must preserve lookup, ownership, atomicity and rollback guarantees. The server stays authoritative.
- Generate `commandId` and all entity IDs and times on the client before sending. A complete Command gives retries and future optimistic execution the same input. Never regenerate these values during server application.
- Name targets by entity ID, not a mutable query such as “the latest entry”.
- A Command is its tag and its fields. The envelope (`commandId`, later `deviceId` and `deviceSeq`) wraps a Command and is made by whoever delivers it: the client's outbox, or `NestedDispatch` for a Command another Command runs. Delivery metadata therefore never collides with a Command's fields, and a Command that is not delivered through Sync carries none.
- Commands declare their possible rejections, including authorization when policy can refuse the action. The dispatcher must not introduce undeclared rejections.
- Keep caller, role and Workspace authority outside the Command ([ADR-0005](0005-request-scoped-workspace-execution.md)).

Deduplicate by Workspace and Command ID, not by tag or input. Generate a fresh UUIDv7 for each Command. An ID that the log already holds for another tag or another Workspace Member is a defect, not a replay, so a reused ID never answers with someone else's result. Serialize Workspace writes through commit so log order matches commit order. Every transaction that changes Workspace data takes that write order first, including the User Commands that write it. Repositories take no row locks, so no lock-order deadlock exists.

A rejection rolls back its Command, not later Commands in a push batch. Session and Workspace access failures reject the whole request. Sparse updates use last-arrival-wins per changed field, without an expected version.

The [dispatcher](../../packages/runtime-server/src/sync/command-dispatcher.ts) owns log insertion. The [Transaction adapter](../../packages/db/src/transaction.pg.ts) takes the write order. The [sync contract](../../packages/protocol/src/rpc/sync.ts) owns exact `Applied` and `Rejected` shapes. [Architecture](../architecture.md#write-path) describes the current execution path.

## Results, stages and side effects

- The log stores each Command's result, its success encoded as JSON, with its row. A delivery of an ID already in the log runs nothing and answers `Applied` with that stored result, so a retry after a lost response returns what the first delivery returned.
- An Operation has up to two stages. `prepare` checks access and makes the calls that read outside the database, such as an Import Source or signing an upload URL, before the transaction, so it holds no write order while a provider answers. It returns `apply`, which runs inside the transaction once for a Command ID. `prepare` runs again when an earlier delivery did not commit, and runs not at all for a logged ID. Most Operations have only `apply` (`makeCommandOperation`); the few with provider calls use `makePreparedCommandOperation`.
- An effect outside the database that follows a write, such as an invitation mail, runs after commit (`transaction.afterCommit`). A delivery that rolls back or replays therefore sends nothing, and a mail that fails is logged and does not undo the write. When the mail is the whole effect, as for a support message, it goes in `prepare`: a crash before commit sends it twice rather than never.
- The log stores the JSON encoding of the Command with every `Redacted` value, such as Import Source credentials, replaced by `"<redacted>"`. The log never holds a secret, so it can hold every Command, Imports included.

## Saves across owners

An edit page saves with one push that holds one Command for each owner whose fields changed. A save that changes nothing pushes nothing. The Project page pushes `UpdateProject` and, when the rate changed, `SetHourlyRate`. Each Command applies on its own, so a save across owners is not atomic. This is correct while no rule spans the owners: a Project and its rate are valid in every combination, so a partial save leaves consistent data, and the UI reports the rejected Command.

## Delivery

Send one push at a time, in order. Retry an unknown outcome with the same Commands before sending the next push. A Command whose result the screen waits for, such as an Import or a file upload, is sent on its own (`CommandOutbox.send`), outside that queue, with a longer timeout, and retried with the same ID; it answers with the stored result. Transport failures, server defects and timeouts do not prove that the server rejected a write. A known rejection drops only that Command, and the other Commands of the push still apply.

The current [outbox](../../packages/app-ui/src/sync/command-outbox.ts) owns timeout and retry limits. It holds Commands in memory, so bounded retries cannot guarantee recovery after failure or restart. After retries are exhausted, another user submission creates a new Command.

## Wire compatibility

The sync contract uses domain Command and rejection schemas directly. Other RPCs build their responses from the same domain schemas and return domain errors directly, so their tags and fields are wire contracts too. After the first desktop release, treat Command tags (`<capability>/<Verb><Entity>`) and declared rejection sets as wire contracts. Keep existing tags stable and rejection sets additive. Add optional fields or new tags without breaking older supported builds. When meaning changes, add a tag and retain the old case until no supported build sends it.

Each desktop build sends its version. Raising the server's minimum retires unsupported cases or faulty builds. Reject outdated builds with HTTP 426 before decoding, so removed payloads still receive one clear upgrade response. The app shows an update screen and stops retries. Browsers run the current deployment and send no version. The response deliberately omits `Upgrade`: an app version is not a transport protocol.

The [wire contract snapshot](../../packages/protocol/tests/wire-contract.test.ts) records the JSON Schema of every RPC payload, success and error, Sync Commands included, both as sent and with the rules a decoder applies. A contract change shows as a snapshot diff in review. [CI](../../.github/workflows/wire.yml) runs it on every pull request. JSON Schema omits BigDecimal and whole-struct checks, such as amount limits and the Time Entry interval. Before the first desktop release, keep the snapshot of the oldest supported build, add payload fixtures captured from that build, and reject removed RPCs, narrower inputs and success or error responses that the build cannot decode.

## Commands that run Commands

A Command may run other Commands when its intent has a rule that spans owners. A form save has no such rule, so it pushes its Commands one by one. The Imports are the first such Commands. Each runs the Commands it dispatches in its own transaction, through `NestedDispatch`, and is all or nothing. The log holds the Import, with its credentials redacted, and after it each Command it dispatches, with an ID of its own, because the row feed and the history of each record read those. A replayed Import answers with its stored result and dispatches nothing. A pure planner that returns the Commands can come when such a Command must run on the client. Only Sync Commands are dispatched, so these Commands do not nest. Linking an imported record (`LinkClient`, `LinkProject`) is a Sync Command for the same reason: the app will link records by hand later, through the same Command.

## Deferred work

Future clients hold local rows rather than replaying the log. Row changes carrying a Command ID can confirm optimistic results. The server's `seq` orders the log, not client reads. The row feed, `sync/pull`, persistent outbox, optimistic apply and log retention remain outside this decision.
