---
status: accepted
---

# One write path through the Command Log

Clients change Workspace data only by pushing Commands to `v1/sync/push`. The server applies each Command through its Operation and appends it to the Command Log in the same transaction. This replaces one write RPC for each Command, and the protocol copy of each Command payload. The log records the intent of each change: which member sent which Command, in which order. It does not record the state before a change, so undo and field history need the row changes that the row feed will carry.

## Seam

Command schemas, Operations and repository ports stay free of the database, HTTP, Electron, provider SDKs and browser state. Thus a client can run the same Operations against its local rows, so an optimistic result follows the real business rules. A client adapter must give the lookup, ownership, atomicity and rollback that the Operation expects. The server stays authoritative.

## Commands

- A Sync Command is a `TaggedCommand`: an envelope (`_tag`, `commandId`) around an `input`. The envelope belongs to the sync protocol and can grow, for example with a client version. The `input` belongs to the owning capability, and an Operation reads only the `input`. Thus an entity with its own `_tag` never collides with the Command's.
- The tag is `<capability>/<Verb><Entity>`, for example `project/UpdateProject`. Do not change a tag after a desktop release.
- The client makes the `commandId` (UUIDv7) and every generated value: entity IDs, `archivedAt`, `startedAt`, `stoppedAt`. A Command in the log is complete, so the client and the server compute the same result from it.
- A Command names each entity that it changes by its ID. It never selects an entity with a query, such as "the running timer", because the answer can change before the Command applies.
- Each Command declares the errors it `rejects`. A Command that a policy can refuse lists `AuthorizationError` too. A `Rejected` outcome carries one of the union of every declared rejection. The dispatcher's handler for a Command may fail only with its declared rejections, so a Command that under-declares does not compile. The declared set is part of the wire contract: add to it, never remove from it.
- `SyncCommand` in `domain/sync` lists the Commands that a client can push. Server-only Commands (Workspace creation, invitations, imports, support) keep their own RPCs, because a client never applies them locally.
- A Command never carries the caller, the role or the Workspace ([ADR-0005](0005-request-scoped-workspace-execution.md)).

## Push

- `SyncCommandOperations` in `domain/sync` maps each tag to one Operation with `SyncCommand.match`, so a client can apply a Command with the same map. The type check fails when a tag has no case, or when an Operation fails with an error its Command does not declare. `CommandDispatcher` in runtime-server orders and logs each Command and then applies it through `SyncCommandOperations`.
- Each Command runs in its own transaction. The log row (`tag`, `command_id`, `input`) is inserted first, with `on conflict do nothing` on `workspace_id` and `command_id`. A Command ID belongs to the log of its Workspace, so a client of one Workspace cannot affect the Commands of another. A Command that is already in the log is not applied again and returns `Duplicate`. Thus a retry after a lost response is safe, also when two retries run at the same time. The dedupe compares only the Command ID, not the tag or the input: the client makes a new UUIDv7 for each Command, so only a client bug can reuse one, and that Command is then lost as a `Duplicate`. The writes of one Workspace take an advisory lock until the transaction ends, so they commit one at a time and `seq` increases in commit order within a Workspace. Only the dispatcher can reach the Operations of synced data, so every change to it is in the log.
- The outcome of each Command is `Applied`, `Duplicate` or `Rejected`. A rejected Command writes nothing, and the Commands after it in the batch still run. `Rejected` carries the domain error as the Operation raised it. Session and Workspace access failures fail the whole request.
- A server-only coordinator that writes Workspace data dispatches the owner Commands through `CommandDispatcher`. For example, an Import pushes `client/CreateClient` and `project/CreateProject` for the importing member. Thus the log contains every change to Workspace data.

## Compositions

The unit of a write is the user's intent, not the page. An edit page has no save button: each field commits its owner's Command with a Patch of that field, so a page can show the fields of two capabilities without a composition. A field whose rule couples it to another field of the same owner commits with that field. A composition is only for one intent that must change two owners together or not at all. It is a Command in `domain/compositions` with a pure planner that returns owner Commands. The dispatcher applies them in plan order in one transaction, so the first failure rolls back all of them. A planner reads only its Command, and it never returns a composition. The log stores the composition, not its plan. No composition exists yet. The dispatcher and the import rules get compositions with the first one.

## Wire contract

`v1/sync/push` uses the domain Command and error schemas directly, so protocol imports domain for that contract only. After the first desktop release, change a Sync Command only in a way that an older client accepts: add an optional field or a new tag. When the meaning of a Command changes, add a new tag and keep the old case until no supported client sends it. Every request from a desktop build carries the version of that build. When the server retires a case, it raises its minimum desktop version. It answers an older build with HTTP 426 (Upgrade Required) before it decodes the request. RFC 9110 asks a 426 to name the protocol to upgrade to in an `Upgrade` header. That does not fit an app version, so the response sends none, on purpose. It answers before it decodes the request, so a build that sends a retired case still fails in one clear way instead of many unclear ones. The app then shows one update screen and stops resending Commands. The server can also raise the minimum to retire a faulty build. The minimum lives in the server, so a server deploy applies it without a desktop release. A browser always runs the latest deploy and sends no version. Before the first desktop release, add a test that holds the JSON Schema of every `v1` RPC that the oldest served build expects. It must fail a removed RPC, a payload that no longer accepts what the build sends, and a success or error that the build cannot decode. Until a build is installed, nothing depends on the surface, so the test would only add work. The version header and the 426 answer ship inside the build, so they exist now. Read RPCs keep their own protocol schemas.

## Command Outbox

- The client's `CommandOutbox` sends Commands one at a time, in order, so the server applies them in the order the user made them.
- After a transport failure, an `InternalServerError` or a push that takes more than 10 seconds, the outcome is unknown: the Command can still apply on the server. Only the same Command answers that, so the client sends it again with the same `commandId`, with backoff, before the next Command goes. Until the outbox persists Commands, the push fails after three more attempts, the field keeps the edit, and its next commit sends a new Command. A persistent outbox will keep the Command instead.
- A rejection drops only that Command. The client shows the error, and the Commands after it still go.

## Conflicts

An update Command carries a sparse `Patch`: only the fields that the user changed. The last Command to reach the server wins for each field. A Command does not carry an expected version.

## Visibility

Workspace membership is the read boundary of the Command Log. Every member of a Workspace can read all log rows of that Workspace, because history needs all of them. Do not put data in a Command that a member must not see.

## Not decided here

The client holds local rows, not a replay of the log. A pull sends row changes with a cursor, and the client runs an Operation against its local rows only for the optimistic result. The pulled row change that carries the `commandId` confirms a pushed Command, so `Applied` carries only the `commandId`. The `seq` stays on the server: it orders the log, and no client reads it. The row feed, `v1/sync/pull`, the persistent outbox, optimistic apply and log retention are not decided here.
