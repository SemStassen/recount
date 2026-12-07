---
status: accepted
---

# Two write lanes and idempotent responses

Recount uses two write lanes for Workspace Commands. **A Sync Command is designed for local apply. A Server-only Command needs server resources or authority.**

- **Sync Commands** change synced Workspace rows without secrets, external provider calls, mail or expiring URLs. Clients send them through `sync/push` under one client-generated `idempotencyKey`. The server applies the Sync Commands of one push in one locked transaction and stores one idempotent response after a successful application.
- **Server-only Command RPCs** run Commands that change Workspace data and need external providers, secrets, mail delivery, signed upload URLs, or authority over Workspace access. Each Server-only Command RPC takes one Command in an envelope (`{ idempotencyKey, command }`) and returns its typed result or domain error directly. On a successful first application, the server applies the Command in a locked transaction and stores the outer request's idempotent response.

A Command is a change that a Workspace Member makes to the data of their Workspace. It has a lane and enters through the dispatcher under a `WorkspaceActor`. The dispatcher stores an idempotent response after a successful first application of the outer request; a failure rolls back without storing one. Every other request is a plain RPC: its handler calls a named method of a Query or Operations service. A plain RPC has no `idempotencyKey`, stores no idempotent response, and the client does not send it again when its outcome is unknown. These are plain RPCs:

- A read.
- A Workspace RPC that changes no Workspace data, such as `support/send-message`, which mails a support message.
- A write that runs under a `UserActor` alone: `workspace/create`, `workspace-invitation/accept` and `identity/update-user-preferences`. Its caller has no membership for the dispatcher to check, or its data belongs to no Workspace. The server makes its ids.

Idempotent responses stay separate from any future intent or audit log. `idempotent_responses` stores the encoded response, the acting Workspace Member, the operation, and expiration time. It omits Command bodies and provider credentials. A File response contains the signed upload URL until cleanup removes the row. Nested Sync Commands dispatched inside a Server-only Command write no rows of their own.

[Architecture](../architecture.md#write-path) names the modules and services of the current path, and how to add a Command.

## Command identity and execution

- Keep Sync Commands, domain Operations and repository ports runtime-agnostic. Future client adapters must preserve lookup, ownership, atomicity and rollback guarantees. The server stays authoritative.
- Generate `idempotencyKey` and all entity IDs and times before sending. A complete Command gives retries and future optimistic execution the same input. Never regenerate these values during server application.
- Name targets by entity ID, not a mutable query such as "the latest entry".
- A Workspace Command declares its lane, `sync` or `server-only`. Only Sync Commands enter the Sync Command registry. Only Server-only Commands get a dedicated RPC.
- Every Workspace Command of either lane enters through one door, the Command dispatcher, which looks up its Operation by tag. Nobody calls an Operation by name.
- A Command is its tag and its fields. Each client request carries a client-generated `idempotencyKey`: `{ idempotencyKey, command }` for a Server-only Command RPC, and `{ idempotencyKey, commands }` for a `sync/push` group. Whoever delivers a request makes its `idempotencyKey` once and reuses it on every retry. Delivery metadata never collides with a Command's fields.
- A Server-only Command may use two phases. `prepare`, when present, runs before and outside the Workspace transaction for slow reads. It only reads, including external reads, and must be safe to run more than once. `apply` runs inside the transaction, may dispatch the Sync Commands its permissions cover, and registers work such as mail to run after commit. A Server-only Command without `prepare` applies directly inside the transaction. After-commit work runs at most once, in memory, after the transaction commits. A crash between the commit and the work loses the work, and a retry then answers with the stored response. A failure of the work is logged and does not fail the Command. `AfterCommit` takes an `Effect`, not a serializable job, so durable delivery later needs its own job or outbox port.
- Commands declare their possible rejections, including authorization when policy can refuse the action. A Workspace Command's `rejection` is what a `Rejected` push outcome carries; its `error` adds `WorkspaceAccessDeniedError`, `WorkspaceBusyError`, `IdempotencyConflictError` and `IdempotencyExpiredError`, which a direct caller can also get. A plain RPC whose Operations method opens a Workspace transaction lists `WorkspaceBusyError` in its errors.
- A Command declares its `success`. After the Operation succeeds, the dispatcher encodes its return with `success`, stores it with an expiration time (7 days by default, or the signed URL's expiration for `file/CreateFile`), and answers that call with the value decoded again, so a field that `success` does not declare never leaves the server. Decoders ignore excess properties (`onExcessProperty: "ignore"`), so older and newer workers can read each other's stored responses across a rolling deploy when added response fields are optional or have decoding defaults.
- Keep caller, role and Workspace authority outside the Command ([ADR-0005](0005-request-scoped-workspace-execution.md)). Both lanes open their Workspace transaction under the Workspace advisory lock, and verify that the caller's active membership and role still match the resolved `WorkspaceActor`. If the member was suspended or removed, the call fails with `WorkspaceAccessDeniedError`. If their role changed mid-request or any lock wait inside the transaction hits `lock_timeout` (`2s`), the call fails with retryable `WorkspaceBusyError`.

Deduplicate requests by `(workspace_id, idempotency_key)`. Both lanes look up the key under `WorkspaceTransaction`, which verifies active membership first. If the stored response is unexpired and matches the member and operation, the dispatcher returns it without applying the Command again. A Server-only Command also looks up the key before `prepare` so an already recorded response skips that phase too. If `prepare` fails with a typed error, the dispatcher checks again in case another delivery committed during preparation. Command access is checked once, by the Operation builder, when the Command runs. A retry that gets the stored response does not check Command access again: a demoted member who is still active gets the result of their applied write. A key matches on the member and the operation, not on the OAuth client, so two OAuth clients of one member share that member's keys. A different member or a different operation logs a warning and fails with `IdempotencyConflictError`. The client makes each key, and the lookup is scoped to a Workspace. A conflict tells the caller only that the key exists in the Workspace. It never returns another member's response. A key that a client makes at random cannot be guessed. An expired key fails with `IdempotencyExpiredError` without running the Operation again. Payloads are not compared: a change to how a Command encodes would otherwise turn a retry that spans a deploy into a false conflict. Every transaction that changes Workspace data takes the Workspace advisory lock first. Repositories take no row locks, so no lock-order deadlock exists.

Known limits follow. Two deliveries of the same Server-only Command envelope that arrive at the same time can both run `prepare` before either applies, because only `apply` runs under the Workspace lock; this is why `prepare` only reads. A retry of `file/CreateFile` returns the original signed upload URL while it is valid. Once the URL expires, the retry fails with `IdempotencyExpiredError`. A retry of `workspace-member/LeaveWorkspace` after a lost response fails at actor resolution, because the member is no longer active. `import/ApplyImport` applies imported Clients and Projects sequentially inside one locked Workspace transaction, so a very large import can hold the Workspace lock past `lock_timeout` (`2s`) for concurrent writers or hit `statement_timeout` (`30s`).

Sparse updates use last-arrival-wins per changed field, without an expected version.

## Pushes and outcomes

A push is one group: one client-generated `idempotencyKey` and a non-empty ordered list of at most 100 Sync Commands. The server applies the group in one Workspace transaction under one lock, so its Commands apply all or none. One Command is a group of one, so every push takes the same path. A push that holds more Commands fails to decode.

The response is a `SyncPushOutcome`:

- `Applied` carries `results`, an array of `{ tag, result }` entries in push order, where `result` is encoded JSON (`NullOr(Json)`). Keeping `result` flat on the wire avoids an N-branch discriminated union in `SyncRpcs`; the outbox checks every tag against the pushed Commands and decodes each result with its Command's `success` schema. A retry of an applied Push returns `Applied` with the stored results.
- `Rejected` carries `index` (the 0-based position of the Command that stopped the push) and `error`: the Command's declared rejection or `UnknownRejection`.

The server stops a push at its first rejected Command and rolls the transaction back. No idempotent response row is stored, because the insert shares the transaction. An unexpected defect, `WorkspaceAccessDeniedError`, `WorkspaceBusyError`, `IdempotencyConflictError` or `IdempotencyExpiredError` fails the push request, and nothing of the push commits.

A caller may rely on these facts:

- The Commands of one push apply together or not at all.
- The pushes of a Workspace apply in the order that its client sends them.
- A retry by the same active Workspace Member returns the same `Applied` response while the stored response is valid.

A screen does not wait for this answer to show what a Sync Command changes, because Sync Commands will apply optimistically on the client later.

An edit page saves with one push that holds one Sync Command for each owner whose fields changed. A save that changes nothing pushes nothing. The Project page pushes `UpdateProject` and, when they changed, `SetHourlyRate` and `SetProjectBudget`. A rejection of one Command leaves every owner unchanged, and the UI reports that rejection.

## Delivery

Send one push at a time per Workspace, in order. The client sends the Commands of one `mutate` call as one push with one `idempotencyKey`. A slow push in one Workspace does not block pushes in another Workspace. Retry unknown transport outcomes, including an HTTP response without the terminal RPC frame, server `500` responses, any HTTP `5xx` status, such as a gateway's `502`, `WorkspaceBusyError` and timeouts with the same `idempotencyKey` before sending the next push of that Workspace. A Server-only Command retries on the same failures with the same envelope. Each attempt of either lane has a timeout, so a request that hangs counts as an unknown outcome; a Server-only Command's timeout is longer, because an Import reads external systems in its `prepare`. Non-transport client errors, `WorkspaceAccessDeniedError`, known rejections, `UnknownRejection`, `IdempotencyConflictError` and `IdempotencyExpiredError` do not retry. Every push refreshes the Workspace's queries once it finishes or fails. `mutate` answers with the result of each Command of its push, or fails with the failure of the Command that stopped the push.

A plain RPC that writes has no `idempotencyKey`, so the server cannot tell a retry from a new write. The client sends it again only after `WorkspaceBusyError`, which the server answers before it applies anything (`rpcMutation`).

An MCP write, an MCP Operation that `execute` code calls, dispatches one Sync Command as a push of one. Its `idempotencyKey` argument is optional. The MCP client makes the key and sends it again to retry a call with an unknown outcome. When the client omits the key, the server makes one, so the server cannot tell a retry of that call from a new write. It returns a conflict as the error code `idempotency_key_reused` and an expired key as `idempotency_key_expired`.

The current outbox holds Commands in memory with timeout and retry limits, so bounded retries cannot guarantee recovery after failure or restart. After retries are exhausted, another user submission creates a new Command.

## Wire compatibility

The sync contract uses domain Command and rejection schemas directly. Unrecognized future rejection tags decode to `UnknownRejection`, so a newer server can add a rejection to a Sync Command without breaking the decoding of a push response on older clients. Only `sync/push` has `UnknownRejection`: a Server-only Command RPC returns its domain error directly, so an older client fails to decode a rejection that a later release adds to a Server-only Command, and the rule below on rejection sets owns that case. Protocol splits `QueryRpcs`, `ServerOnlyCommandRpcs` and `SyncClientRpcs` for clients and merges them into `AppRpcs` at the server edge so client type-checking stays linear as Commands grow. Other RPCs build their responses from the same domain schemas and return domain errors directly, so their tags and fields are wire contracts too. After the first desktop release, treat Command tags (`<capability>/<Verb><Entity>`) and declared rejection sets as wire contracts. A plain RPC is tagged `<capability>/<verb-noun>` in kebab-case with the same capability prefix, such as `workspace/create`. Keep existing tags stable and rejection sets additive. When meaning changes incompatibly, add a tag and retain the old case until no supported build sends it.

Each desktop build sends its version. Raising the server's minimum retires unsupported cases or faulty builds. Reject outdated builds with HTTP 426 before decoding, so removed payloads still receive one clear upgrade response. The app shows an update screen and stops retries. Browsers run the current deployment and send no version. The response deliberately omits `Upgrade`: an app version is not a transport protocol.

The [wire contract test](../../packages/protocol/tests/wire-contract.test.ts) records sharded [JSON Schema snapshots](../../packages/protocol/tests/snapshots) for each RPC group and for Sync Command `success` schemas (`sync-results.snapshot.json`), both as sent and with decoder rules, and fails on stale snapshot files. A contract change shows as a snapshot diff in review. [CI](../../.github/workflows/wire.yml) runs it on every pull request. JSON Schema omits BigDecimal and whole-struct checks, such as amount limits and the Time Entry interval. Before the first desktop release, keep the snapshots of the oldest supported build, add payload fixtures captured from that build, and reject removed RPCs, narrower inputs and success or error responses that the build cannot decode.

## Commands that run Commands

A Server-only Command may dispatch Sync Commands from its `apply` when its workflow spans owners. The dispatch accepts only the Sync Commands that the Server-only Command's permissions cover and turns a nested rejection into a defect, so a Server-only Command cannot catch it and commit partial work. Nested Commands write no `idempotent_responses` rows of their own because the outer Server-only Command's `idempotencyKey` already protects the transaction. Imports read external records in `prepare`, outside the lock, then plan from current Client and Project Links and apply the entire Import in `apply`, all or nothing. While an Import holds the Workspace lock, concurrent writes wait up to `lock_timeout` (`2s`) and retry on `WorkspaceBusyError`. External Client and Project Links are written in the same transaction through the connector capability's `LinkOperations`.

## Deferred work

Future clients hold local rows synced from a monotonic row feed (`sync/pull`), paired with a persistent outbox and optimistic apply. Durable after-commit jobs, scheduled cleanup of expired `idempotent_responses` rows, and batching or chunking large sequential `import/ApplyImport` runs remain outside this decision.
