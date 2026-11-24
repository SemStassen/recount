---
status: accepted
---

# One write path through the Command Log

Recount uses two write lanes. Each lane matches how the action runs:

- **Sync Commands** change Workspace entities without secrets, external provider calls, mail or expiring URLs. Clients send them through `sync/push`. The server logs and applies each Sync Command in one transaction. Client Links and Project Links are Sync Commands too, so imports leave a complete record in the Command Log.
- **Action RPCs** run online-only server workflows. These workflows call external providers, handle secrets, send mail, mint signed upload URLs, manage Workspace membership and invitations, or run under `UserActor` outside a Workspace. Each Action RPC takes one Command and returns its result or domain error directly.

The log records intent, not previous state. It is neither the current-data source of truth nor sufficient for undo or field history. The log holds every Sync Command, including data some roles must not see, such as rates. A reader of the log shows each entry only to roles that may see its data ([ADR-0013](0013-workspace-permissions.md)).

## Command identity and execution

- Keep Sync Commands, domain Operations and repository ports runtime-agnostic. Future client adapters must preserve lookup, ownership, atomicity and rollback guarantees. The server stays authoritative.
- Generate `commandId` and all entity IDs and times before sending. A complete Command gives retries and future optimistic execution the same input. Never regenerate these values during server application.
- Name targets by entity ID, not a mutable query such as "the latest entry".
- A Command is its tag and its fields. The envelope (`commandId`, later `deviceId` and `deviceSeq`) wraps a Sync Command and is made by whoever delivers it: the client's outbox, or the dispatcher for a Sync Command that a server workflow runs. Delivery metadata never collides with a Command's fields.
- Commands declare their possible rejections, including authorization when policy can refuse the action.
- Keep caller, role and Workspace authority outside the Command ([ADR-0005](0005-request-scoped-workspace-execution.md)). Re-verify active Workspace membership and current role inside the Workspace transaction lock (`WorkspaceActorVerifier` and `VerifiedWorkspaceActor`), so role changes and suspensions take effect before the next write commits.

Deduplicate by Workspace and Command ID. When a Command ID is already in the log of the Workspace, compare the acting member, tag and JSON payload. An identical replay returns `Duplicate`. A different member, tag or payload returns `Failed` with reason `conflict`. Serialize Workspace writes through commit so log order matches commit order. Every transaction that changes Workspace data takes that write order first, including coordinators. Repositories take no row locks, so no lock-order deadlock exists.

A rejection or per-Command defect rolls back only that Command, not earlier or later Commands in a push batch. Session and Workspace access failures reject the whole request. Sparse updates use last-arrival-wins per changed field, without an expected version.

[`@recount/sync`](../../packages/sync/AGENTS.md) owns the domain-agnostic envelope, outcome contract, client outbox engine and server dispatcher engine. The [runtime dispatcher](../../packages/runtime-server/src/sync/command-dispatcher.ts) wires `SyncCommandOperations` and [SQL Command Log](../../packages/runtime-server/src/sync/command-log.pg.ts). The [Transaction adapter](../../packages/db/src/transaction.pg.ts) sets transaction timeouts, takes the write order and runs post-commit hooks. The [sync contract](../../packages/protocol/src/rpc/sync.ts) owns `Applied`, `Duplicate`, `Rejected` and `Failed` shapes. [Architecture](../architecture.md#write-path) describes the current execution path.

## Saves across owners

An edit page saves with one push that holds one Sync Command for each owner whose fields changed. A save that changes nothing pushes nothing. The Project page pushes `UpdateProject` and, when the rate changed, `SetHourlyRate`. Each Command applies on its own, so a save across owners is not atomic. This is correct while no rule spans the owners: a Project and its rate are valid in every combination, so a partial save leaves consistent data, and the UI reports the rejected Command.

## Delivery

Send one push at a time per Workspace, in order. A slow push in one Workspace does not block pushes in another Workspace. Retry an unknown transport outcome with the same Commands before sending the next push of that Workspace. Network transport failures, server `500` responses and timeouts do not prove that the server rejected a write. Non-transport client errors, known rejections, `UnknownRejection` and `Failed` outcomes do not retry.

The current [outbox](../../packages/app-ui/src/sync/command-outbox.ts) configures [`makeCommandOutbox`](../../packages/sync/src/client/command-outbox.ts) with timeout and retry limits. It holds Commands in memory, so bounded retries cannot guarantee recovery after failure or restart. After retries are exhausted, another user submission creates a new Command.

## Wire compatibility

The sync contract uses domain Command and rejection schemas directly. Unrecognized future rejection tags decode to `UnknownRejection`, so a newer server can add a rejection without breaking batch decoding on older clients. Other RPCs build their responses from the same domain schemas and return domain errors directly, so their tags and fields are wire contracts too. After the first desktop release, treat Command tags (`<capability>/<Verb><Entity>`) and declared rejection sets as wire contracts. Keep existing tags stable and rejection sets additive. Add optional fields or new tags without breaking older supported builds. When meaning changes, add a tag and retain the old case until no supported build sends it.

Each desktop build sends its version. Raising the server's minimum retires unsupported cases or faulty builds. Reject outdated builds with HTTP 426 before decoding, so removed payloads still receive one clear upgrade response. The app shows an update screen and stops retries. Browsers run the current deployment and send no version. The response deliberately omits `Upgrade`: an app version is not a transport protocol.

The [wire contract test](../../packages/protocol/tests/wire-contract.test.ts) records sharded [JSON Schema snapshots](../../packages/protocol/tests/snapshots) for each RPC group, both as sent and with decoder rules. A contract change shows as a snapshot diff in review. [CI](../../.github/workflows/wire.yml) runs it on every pull request. JSON Schema omits BigDecimal and whole-struct checks, such as amount limits and the Time Entry interval. Before the first desktop release, keep the snapshots of the oldest supported build, add payload fixtures captured from that build, and reject removed RPCs, narrower inputs and success or error responses that the build cannot decode.

## Commands that run Commands

A server coordinator may dispatch Sync Commands when its workflow spans owners or external reads. Imports validate client choices first, derive deterministic entity IDs and nested Command IDs from `importId`, and apply work in bounded transaction chunks so retries skip completed steps without holding the Workspace lock across unbounded batches. The log holds the dispatched Sync Commands (`CreateClient`, `LinkClient`, `CreateProject`, `LinkProject`), not the outer Import Command, because the Import carries provider credentials that the log must never store.

## Deferred work

Future clients hold local rows rather than replaying the log. Row changes carrying a Command ID can confirm optimistic results. The server's `seq` orders the log, not client reads. The row feed, `sync/pull`, persistent outbox, optimistic apply and log retention remain outside this decision.
