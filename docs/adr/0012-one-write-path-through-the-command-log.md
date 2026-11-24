---
status: accepted
---

# One write path through the Command Log

Clients change Workspace data only through `sync/push`. Apply each Command and append its log row in one transaction. Server-only coordinators dispatch owner Commands too, so no synced write escapes the log. This replaces per-action write RPCs and duplicate protocol Command schemas.

The log records intent, not previous state. It is neither the current-data source of truth nor sufficient for undo or field history. The log holds every Command, including data some roles must not see, such as rates. A reader of the log shows each entry only to roles that may see its data ([ADR-0013](0013-workspace-permissions.md)).

## Command identity and execution

- Keep Commands, Operations and repository ports runtime-agnostic. Future client adapters must preserve lookup, ownership, atomicity and rollback guarantees. The server stays authoritative.
- Generate `commandId` and all entity IDs and times on the client before sending. A complete Command gives retries and future optimistic execution the same input. Never regenerate these values during server application.
- Name targets by entity ID, not a mutable query such as “the latest entry”.
- A Command is its tag and its fields. The envelope (`commandId`, later `deviceId` and `deviceSeq`) wraps a Command and is made by whoever delivers it: the client's outbox, or the dispatcher for a Command another Command runs. Delivery metadata therefore never collides with a Command's fields, and a Command that is not delivered through Sync carries none.
- Commands declare their possible rejections, including authorization when policy can refuse the action. The dispatcher must not introduce undeclared rejections.
- Keep caller, role and Workspace authority outside the Command ([ADR-0005](0005-request-scoped-workspace-execution.md)). Server-only actions retain their own RPCs because clients never execute them locally.

Deduplicate by Workspace and Command ID, not by tag or input. A reused ID silently loses the second intent, so generate a fresh UUIDv7 for each Command. Serialize Workspace writes through commit so log order matches commit order. Every transaction that changes Workspace data takes that write order first, including coordinators. Repositories take no row locks, so no lock-order deadlock exists.

A rejection rolls back its Command, not later Commands in a push batch. Session and Workspace access failures reject the whole request. Sparse updates use last-arrival-wins per changed field, without an expected version.

The [dispatcher](../../packages/runtime-server/src/sync/command-dispatcher.ts) owns log insertion. The [Transaction adapter](../../packages/db/src/transaction.pg.ts) takes the write order. The [sync contract](../../packages/protocol/src/rpc/sync.ts) owns exact `Applied`, `Duplicate` and `Rejected` shapes. [Architecture](../architecture.md#write-path) describes the current execution path.

## Saves across owners

An edit page saves with one push that holds one Command for each owner whose fields changed. A save that changes nothing pushes nothing. The Project page pushes `UpdateProject` and, when the rate changed, `SetHourlyRate`. Each Command applies on its own, so a save across owners is not atomic. This is correct while no rule spans the owners: a Project and its rate are valid in every combination, so a partial save leaves consistent data, and the UI reports the rejected Command.

## Delivery

Send one push at a time, in order. Retry an unknown outcome with the same Commands before sending the next push. Transport failures, server defects and timeouts do not prove that the server rejected a write. A known rejection drops only that Command, and the other Commands of the push still apply.

The current [outbox](../../packages/app-ui/src/sync/command-outbox.ts) owns timeout and retry limits. It holds Commands in memory, so bounded retries cannot guarantee recovery after failure or restart. After retries are exhausted, another user submission creates a new Command.

## Wire compatibility

The sync contract uses domain Command and rejection schemas directly. Other RPCs build their responses from the same domain schemas and return domain errors directly, so their tags and fields are wire contracts too. After the first desktop release, treat Command tags (`<capability>/<Verb><Entity>`) and declared rejection sets as wire contracts. Keep existing tags stable and rejection sets additive. Add optional fields or new tags without breaking older supported builds. When meaning changes, add a tag and retain the old case until no supported build sends it.

Each desktop build sends its version. Raising the server's minimum retires unsupported cases or faulty builds. Reject outdated builds with HTTP 426 before decoding, so removed payloads still receive one clear upgrade response. The app shows an update screen and stops retries. Browsers run the current deployment and send no version. The response deliberately omits `Upgrade`: an app version is not a transport protocol.

The [wire contract snapshot](../../packages/protocol/tests/wire-contract.test.ts) records the JSON Schema of every RPC payload, success and error, Sync Commands included, both as sent and with the rules a decoder applies. A contract change shows as a snapshot diff in review. [CI](../../.github/workflows/wire.yml) runs it on every pull request. JSON Schema omits BigDecimal and whole-struct checks, such as amount limits and the Time Entry interval. Before the first desktop release, keep the snapshot of the oldest supported build, add payload fixtures captured from that build, and reject removed RPCs, narrower inputs and success or error responses that the build cannot decode.

## Commands that run Commands

A Command may run other Commands when its intent has a rule that spans owners. A form save has no such rule, so it pushes its Commands one by one. The Imports are the first such Commands. Each runs the Commands it dispatches in one transaction. The log holds those Commands, not the Import, because the row feed and the history of each record read them. An Import also holds Import Source credentials, which the log must not store. A pure planner that returns the Commands can come when such a Command must run on the client. Only Sync Commands are dispatched, so these Commands do not nest.

## Deferred work

Future clients hold local rows rather than replaying the log. Row changes carrying a Command ID can confirm optimistic results. The server's `seq` orders the log, not client reads. The row feed, `sync/pull`, persistent outbox, optimistic apply and log retention remain outside this decision.
