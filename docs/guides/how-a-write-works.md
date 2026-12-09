# How a write works

This guide is for an engineer who knows CRUD over REST or RPC and reads a Recount write for the first time. After it, you can follow any write in the repo and judge if it looks right. [Architecture](../architecture.md#write-path) names every module, and [ADR-0012](../adr/0012-two-write-lanes-and-idempotent-responses.md) gives the reasons and the rules.

In CRUD, each resource has its own endpoints, and each endpoint opens its own transaction and checks its own access. Here, a Workspace Member changes the data of their Workspace with a named Command that the client makes whole, ids included, so a retry sends the same request again and the server applies it once. Every Command passes one door, the dispatcher. It verifies the Workspace Member under the Workspace lock and checks Command access in the Operation's phase. A prepared Server-only Command checks access during `prepare`, outside the lock; other Commands check access while applying inside the transaction. The dispatcher stores the idempotent response only after a successful application. Everything else is a plain RPC: a read, or a write that is not such a change, such as creating a Workspace (example 3).

## If you know CRUD

| In CRUD | Here | Where |
| --- | --- | --- |
| Request DTO and route | A Command: a tagged schema with its fields, plus `lane`, `access`, `rejects` and `success` | A capability's `sync-commands.ts` or `server-only-commands.ts` in domain, such as [project/sync-commands.ts](../../packages/domain/src/project/sync-commands.ts) |
| One mutation endpoint for each resource | Client delivery uses `sync/push` for Sync Commands and one dedicated RPC for each Server-only Command. A Server-only Operation may also dispatch nested Sync Commands. | [rpc/sync.ts](../../packages/protocol/src/rpc/sync.ts), [rpc/server-only-command-rpc.ts](../../packages/protocol/src/rpc/server-only-command-rpc.ts) |
| Controller | A one-line handler that calls the dispatcher | [rpc/sync.ts](../../packages/runtime-server/src/rpc/sync.ts), [server-only-command-rpc-handler.ts](../../packages/runtime-server/src/rpc/server-only-command-rpc-handler.ts) |
| Service method | An Operation, keyed by the Command's tag | [project-sync-operations.ts](../../packages/domain/src/project/project-sync-operations.ts) |
| Auth guard | `access` on the Command. The Operation builder runs it, so no Operation can skip it. | `makeWorkspaceSyncOperation` in [kernel command.ts](../../packages/kernel/src/command.ts), `makeWorkspaceServerOnlyOperation` in [workspace-server-only-operation.ts](../../packages/runtime-server/src/command/workspace-server-only-operation.ts) |
| `db.transaction` | `WorkspaceTransaction`. Only the dispatcher opens it. | [workspace-transaction.ts](../../packages/runtime-server/src/execution/workspace-transaction.ts) |
| Idempotency key | Client-generated `idempotencyKey` per request, checked against `idempotent_responses` | `makeCommandEnvelope` in [workspace-command.ts](../../packages/domain/src/command/workspace-command.ts), [idempotent-responses.ts](../../packages/runtime-server/src/command/idempotent-responses.ts) |
| Repository | A port in domain and a `.pg.ts` adapter in runtime-server | [project-repository.ts](../../packages/domain/src/project/project-repository.ts), [project-repository.pg.ts](../../packages/runtime-server/src/capabilities/project/project-repository.pg.ts) |
| GET endpoints | Queries: plain RPCs that a Query service answers | [protocol rpc/project.ts](../../packages/protocol/src/rpc/project.ts), [project-queries.ts](../../packages/runtime-server/src/capabilities/project/project-queries.ts) |
| A mutation call | `mutateWorkspace(...)` | [command-client.ts](../../packages/app-ui/src/command/command-client.ts) |
| Error response | Typed domain errors that the Command lists in `rejects` | The Command definition |

## The path

```mermaid
sequenceDiagram
    participant Screen
    participant Client as mutateWorkspace and CommandClient
    participant Handler as RPC handler
    participant Dispatcher as WorkspaceCommandDispatcher
    participant Operation
    participant DB as Repository and PostgreSQL
    Screen->>Client: mutateWorkspace(command)
    Client->>Handler: sync/push or Server-only Command RPC, with idempotencyKey
    Handler->>Dispatcher: dispatchSyncGroup or dispatchServerOnly
    alt Server-only Command has prepare
        Dispatcher->>DB: Lock, verify Workspace Member and role, early lookup
        alt Early lookup hit
            Note over Dispatcher,Handler: Return stored response. Skip prepare, apply and store.
        else Early lookup miss
            Dispatcher->>Operation: Check Command access and prepare outside lock
            Operation-->>Dispatcher: Prepared value or typed failure
            alt Prepare returns typed failure
                Dispatcher->>DB: Lock, verify Workspace Member and role, recheck key
                Note over Dispatcher,Handler: Hit returns stored response. Miss returns typed failure without storing.
            else Prepare succeeds
                Dispatcher->>DB: Lock, verify Workspace Member and role, recheck key
                Note over Dispatcher,Operation: Hit returns stored response. Miss is eligible to apply.
            end
        end
    else Sync or Server-only Command without prepare
        Dispatcher->>DB: Lock, verify Workspace Member and role, lookup key
        Note over Dispatcher,Operation: Hit returns stored response. Miss is eligible to apply.
    end
    opt Delivery reached an apply-eligible miss
        Note over Dispatcher,Operation: Check access here unless prepare already checked it
        Dispatcher->>Operation: Apply Command with context, or Sync Operation by tag
        Operation->>DB: Repository reads and writes
        alt Apply succeeds
            Dispatcher->>DB: Store outer request response
            Note over Dispatcher,Operation: Commit, then run any newly registered AfterCommit work
        else Apply returns typed rejection
            Note over Dispatcher,DB: Roll back. Store no response.
        end
    end
    Dispatcher-->>Handler: One outcome: result, stored response or rejection
    Handler-->>Client: SyncPushOutcome, or the Server-only Command's result or error
    Client-->>Screen: Exit, then the Workspace's queries refresh
```

## Example 1: rename a Project (a Sync Command)

1. [project-detail-page.tsx](../../packages/app-ui/src/features/project/project-detail-page.tsx): `onSubmit` receives the decoded form value, and `changedValues` makes a sparse `patch` that holds only `name`. The page builds `UpdateProjectCommand.make({ projectId, patch })`, adds `SetProjectBudget` only if the budget changed, and returns `withExitToast(mutateWorkspace(commands), ...)`.
2. [command-client.ts](../../packages/app-ui/src/command/command-client.ts) reads `CurrentWorkspace`, calls `CommandClient.mutate`, sees Sync Commands and hands them to the outbox. Whatever the outcome, it then refreshes every mounted query of the Workspace.
3. [command-outbox.ts](../../packages/app-ui/src/command/command-outbox.ts) generates one `idempotencyKey` for the push group. It waits for the earlier push of the same Workspace, then calls `deliverUntilKnown`, which sends `{ idempotencyKey, commands }` again after a timeout, a lost connection, a `5xx` or `WorkspaceBusyError`.
4. [CommandRpcClient](../../packages/app-ui/src/command/command-rpc-client.ts) sends `sync/push` with the Workspace header.
5. [protocol rpc/sync.ts](../../packages/protocol/src/rpc/sync.ts) decodes the payload: one `idempotencyKey` and 1 to 100 registered Sync Commands. The middleware resolves the caller's `WorkspaceActor` (Workspace, Workspace Member, role).
6. [runtime-server rpc/sync.ts](../../packages/runtime-server/src/rpc/sync.ts) builds the request's services (`withWorkspaceExecution`) and calls `dispatchSyncGroup`.
7. [workspace-command-dispatcher.ts](../../packages/runtime-server/src/command/workspace-command-dispatcher.ts) opens `WorkspaceTransaction`, which takes the Workspace's lock and checks the member is still active with the same role. It looks up `idempotencyKey` in `idempotent_responses`. On a matching, unexpired hit it returns the stored response without running the Commands again. On a miss it runs each Command's Operation in order. If all succeed, it stores one response row for the Push; if one rejects, the transaction rolls back without storing a response.
8. [sync-command-operations.ts](../../packages/domain/src/command/sync-command-operations.ts) finds the Operation under the tag `project/UpdateProject`.
9. [project-sync-operations.ts](../../packages/domain/src/project/project-sync-operations.ts): the Operation was built with `makeWorkspaceSyncOperation`, so it checks `access` (`project:write`) first. Then it loads the Project, merges the patch, validates the result with `Project.make`, checks a new Client, and saves.
10. [project-repository.pg.ts](../../packages/runtime-server/src/capabilities/project/project-repository.pg.ts) runs the `UPDATE`, filtered on the Workspace.
11. The dispatcher encodes each result with its Command's `success` (`Project`). [IdempotentResponses](../../packages/runtime-server/src/command/idempotent-responses.ts) stores the response with a 7-day TTL, so the first answer and a retry that returns the stored response carry the same value.
12. The transaction commits. The handler returns `Applied` with the encoded results. If a Command was rejected, the transaction rolls back and the handler returns `Rejected` with the stopping index and error.
13. The outbox verifies the returned tags match the pushed Commands and decodes each result with its Command's `success` schema. It returns the results, or fails with the rejection. The page wraps the write with `withExitToast`, with a message for each rejection it expects.

Per feature, you write about five files: the Command ([sync-commands.ts](../../packages/domain/src/project/sync-commands.ts)), the Operation ([project-sync-operations.ts](../../packages/domain/src/project/project-sync-operations.ts)), the repository port and adapter ([project-repository.ts](../../packages/domain/src/project/project-repository.ts), [project-repository.pg.ts](../../packages/runtime-server/src/capabilities/project/project-repository.pg.ts)) and the screen. The entity ([project.ts](../../packages/domain/src/project/project.ts)) exists for reads anyway. Everything else in the steps above is written once and serves every Sync Command.

## Example 2: upload an avatar (a Server-only Command)

Only the differences from example 1:

1. [avatar-upload.tsx](../../packages/app-ui/src/features/settings/avatar-upload.tsx) calls `uploadAvatarRequest` in [atoms/file.ts](../../packages/app-ui/src/atoms/file.ts). The Effect crops the image and builds `CreateFileCommand.make({ contentType })`, which makes the `fileId` on the client.
2. It calls `mutateWorkspace(command)`. A Server-only Command does not go through the outbox: `CommandClient` wraps it in an envelope (`{ idempotencyKey, command }`) and sends it as its own RPC, `file/CreateFile`, through `deliverUntilKnown` with a longer timeout.
3. [protocol rpc/file.ts](../../packages/protocol/src/rpc/file.ts) defines the RPC with `serverOnlyCommandRpc(CreateFileCommand)`: the payload is the envelope, the success is the Command's `success`, the error is the Command's `error`. There are no outcomes.
4. [runtime-server rpc/file.ts](../../packages/runtime-server/src/rpc/file.ts) maps the tag to `serverOnlyCommandRpcHandler`, which calls `dispatchServerOnly`.
5. The dispatcher opens `WorkspaceTransaction` and looks up `idempotencyKey`. On a hit, it answers with the stored response without running `prepare` or `apply`.
6. On a miss, [file-server-only-operations.ts](../../packages/runtime-server/src/capabilities/file/file-server-only-operations.ts) (built with `makeWorkspaceServerOnlyOperation`) checks `access` and runs `prepare` outside the transaction: it asks file storage for a signed upload URL. After successful preparation, the dispatcher opens `WorkspaceTransaction` again and rechecks `idempotent_responses`. On a hit, it returns the stored response without applying or storing again. On a miss, `apply` inserts the File row and returns the URL; the dispatcher stores the response until the signed URL expires (`responseExpiresAt`). Only the delivery that applies the write can register `AfterCommit` work. The general diagram above shows typed preparation failures for Commands that have them.
7. The RPC answers with the result or the domain error directly. The Effect uploads the bytes to the URL, and the profile page then sets the avatar with a Sync Command, `UpdateSelfWorkspaceMember`.

A Server-only Command can also dispatch Sync Commands from its `apply` (an Import creates Clients and Projects this way, see [import-server-only-operations.ts](../../packages/runtime-server/src/capabilities/import/import-server-only-operations.ts)), and schedule work such as mail that runs only after the commit (`AfterCommit`).

## Example 3: create a Workspace (a plain RPC, not a Command)

A User who creates a Workspace is not a Workspace Member of it yet. The dispatcher has no Workspace Member to check, so this write is not a Command.

[create-workspace-page.tsx](../../packages/app-ui/src/features/onboarding/create-workspace-page.tsx) calls `createWorkspaceRequest` in [atoms/workspace.ts](../../packages/app-ui/src/atoms/workspace.ts), an Effect function built with `userRequest`. It sends the RPC `workspace/create` with the name, slug and time zone: no Command, no `idempotencyKey`, no outbox, no stored idempotent response. [protocol rpc/workspace.ts](../../packages/protocol/src/rpc/workspace.ts) declares it with `Rpc.make`. The handler in [rpc/workspace.ts](../../packages/runtime-server/src/rpc/workspace.ts) calls `WorkspaceCreationOperations.createWorkspace`. [workspace-creation-operations.ts](../../packages/runtime-server/src/capabilities/workspace/workspace-creation-operations.ts) makes the Workspace id and opens its own `Transaction` on the new Workspace, because no Workspace Member exists yet for `WorkspaceTransaction` to check.

`workspace-invitation/accept` and `identity/update-user-preferences` are plain RPCs in the same way. `userRequest` sends a write again only after `WorkspaceBusyError`, which the server answers before it applies anything. It does not retry an unknown outcome: without an Idempotency Key, the server cannot tell a retry from a new write.

There are two client write styles today, both run as Effects through an action, form submit or `useWorkspaceRunner` / `useUserRunner`:

- `mutateWorkspace` sends a Workspace Command of either lane (Sync or Server-only), reading `CurrentWorkspace`. Use it by default.
- `userRequest` or `workspaceRequest` in `atoms/` sends a plain RPC that writes: one that runs for a User alone, such as `workspace/create`, or a Workspace RPC that changes no Workspace data, such as `support/send-message`. Its client (`QueryRpcs`) cannot send `sync/push` or a Server-only Command RPC.

## Why each piece exists

- **Command.** A write is data with a name, so it can be retried and later applied on a client. It holds no caller or role: the server reads those from the session.
- **Ids and times made by the client.** A retry carries the same ids, and a future client applies the same input as the server. A Sync Operation never invents a value that belongs to the Command.
- **Client-generated `idempotencyKey`.** The server can tell a retry from a new write. The client makes one key per Server-only Command request or `sync/push` group and reuses it across retries.
- **Two lanes.** A Sync Command is one a client can later apply to its own rows offline. A Server-only Command needs the server: secrets, external calls, mail, signed URLs or Workspace Member authority.
- **Plain RPC.** Everything that is not a Command: a read, a Workspace RPC that changes no Workspace data, and the three writes that run for a User alone (`workspace/create`, `workspace-invitation/accept`, `identity/update-user-preferences`). These requests do not need the dispatcher's combination of a Workspace Member check and an Idempotent Response. A handler calls a named service method instead.
- **Registries** (`SyncCommand`, `ServerOnlyCommand`, and `WorkspaceCommand` for both lanes). Every Command a client can send has an Operation: the compiler demands one for each registered tag.
- **Operation builders.** The builder keeps the Command payload, phase inputs and dispatch context typed, and ensures the access check runs before the Operation.
- **Dispatcher.** One door: verify the Workspace Member under the lock, look up the idempotent response, and run the required Operation phase. A prepared Server-only Command also checks access and prepares outside the lock, then rechecks under the lock after either preparation result. The dispatcher stores a response only after the outer Operation succeeds.
- **Group push, all or none.** A save that changes several records, such as a Project and its budget or moving an Hourly Rate to another day, applies completely or not at all.
- **Nested dispatch.** A Server-only Command that creates records of other capabilities runs their own Sync Commands, so their rules run inside the same transaction. Nested Commands write no idempotent response rows of their own because the outer Server-only Command's `idempotencyKey` already protects the request. A nested rejection is a defect, so the Server-only Command cannot commit half of its work.
- **`prepare`, `apply` and after-commit work.** Slow external reads do not hold the Workspace lock. Only the delivery that applies the write can send mail after commit.
- **`idempotent_responses`.** Stores encoded JSON responses with the Workspace Member, operation and expiry needed to match a retry. It is not an intent or audit log. [ADR-0012](../adr/0012-two-write-lanes-and-idempotent-responses.md#command-identity-and-execution) defines access and expiration.
- **Outcomes** `Applied` and `Rejected`. In an all-or-none push, the client receives either the encoded results of all pushed Commands or the stopping index and error.
- **`rejects`, `rejection`, `error`.** `rejects` lists what the Operation can refuse. `rejection` adds what `access` can refuse, and is what a `Rejected` outcome carries. `error` adds the dispatcher's refusals (`WorkspaceAccessDeniedError`, `WorkspaceBusyError`, `IdempotencyConflictError`, `IdempotencyExpiredError`), and is what an RPC declares.
- **`WorkspaceTransaction`.** The writes of one Workspace run one at a time, so no write changes a row between another write's read and its save. It also refuses a member who lost access or changed role during the request.
- **`CommandOutbox`.** Sends one push at a time per Workspace, in order. It is an in-memory queue today, not a persistent one: a reload loses a push that has no outcome yet.
- **`CommandRpcClient` and `AtomRpcClient`.** `AtomRpcClient` binds `QueryRpcs`, while `CommandRpcClient` binds `ServerOnlyCommandRpcs` and `SyncClientRpcs`. Only `CommandRpcClient` can send `sync/push` and Server-only Command RPCs, so a Workspace Command always gets an `idempotencyKey` and safe retries.
- **`deliverUntilKnown`.** Sends the same request again while the outcome is unknown or the Workspace is busy. If the write already applied, the server returns the stored response without applying it again.

## Vocabulary

Each verb has one meaning in this code:

| Verb | Means |
| --- | --- |
| `mutate` | A screen or Effect sends Commands (`mutateWorkspace`, `CommandClient.mutate`). |
| `deliver` | Send with retries, with the same envelope each time (`deliverUntilKnown`). |
| `push` | The `sync/push` request, which carries a group of Sync Commands. |
| `send` | One RPC call (`CommandRpcClient.send`, `AtomRpcClient.send`). |
| `dispatch` | The server doors that run Commands (`dispatchServerOnly`, `dispatchSyncGroup`), and a Server-only Command's call to run a nested Sync Command. |
| `apply` | Change rows inside the transaction. |
| `prepare` | Read before the transaction, outside the lock. |

"Sync" means that the Command will sync to a local copy on the client later. It does not mean synchronous. The nouns are Sync Command and Server-only Command; the [glossary](../../CONTEXT.md) defines them.

## Where things live

A file's path tells you which rules apply to it:

- Sync Operations live in `packages/domain`, in `<capability>-sync-operations.ts`. They read no clock and do no IO of their own, because a client will run them later. They reach data only through repository ports.
- Server-only Operations live in `packages/runtime-server/src/capabilities`, in `<capability>-server-only-operations.ts`. They may call external systems and read the clock.
- An Operations file runs the Commands of the Command file with the same kind: `project/sync-commands.ts` and `project/project-sync-operations.ts`. A service named only `…Operations`, such as `LinkOperations` or `WorkspaceCreationOperations`, runs no Command. It has named methods, and an Operation or an RPC handler calls it.
- The `rpc/<capability>.ts` files in protocol and runtime-server hold plain RPCs and the RPCs of Server-only Commands. They never hold a Sync Command, because every Sync Command goes through `sync/push` and has no RPC of its own. So `rpc/project.ts` holds only reads. To find "update project", read domain [project/sync-commands.ts](../../packages/domain/src/project/sync-commands.ts) and [project-sync-operations.ts](../../packages/domain/src/project/project-sync-operations.ts). A plain RPC's tag is kebab-case and has the same capability prefix as the capability's Commands, such as `workspace/list` and `workspace/create` beside `workspace/UpdateWorkspace`.

## Adding a write

Follow [Adding a Command](../architecture.md#adding-a-command) in the architecture.
