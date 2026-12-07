# Architecture

Capability modules do not depend on a runtime. The server runtime executes them and is authoritative. A future client will run the same Operations against local rows for optimistic results. Clients already write only through Commands, so keep this seam intact ([ADR-0012](adr/0012-two-write-lanes-and-idempotent-responses.md)).

Local rows, a persistent Command Outbox and optimistic apply are not built yet. The current outbox holds pending Commands in memory.

The packages form two zones. The rule that matters is that nothing in the browser-safe zone imports the server runtime zone: domain is the code that a local-first client will also run, so it must never pull in Postgres, Node or Better Auth.

```text
 BROWSER-SAFE (browser, Electron renderer, later a CLI and local rows)   SERVER RUNTIME (Worker, Node tools, tests)

 kernel          IDs, primitives, actors, Transaction, permissions        db              tables, migrations
 domain          entities, Commands, pure rules; `/operations` and `/ports`  runtime-server  SQL adapters, Queries, Server-only Commands
 protocol        RPC contracts from domain schemas, public API                             Operations, auth, the HTTP and RPC
 ui, app-ui      design system, shared UI and host interfaces                              edge (handlers, routes, server)
 web, desktop    host composition; desktop also owns the Recorder         notifications-  Mailer contract between runtime-server
 landing         marketing site                                             shared        and the notifications Worker
                                                                          core, client-   Workers
                                                                          api, mcp,
                                                                          notifications
                                                                          stacks          one folder per Alchemy stack: recount
                                                                                          (every app's Worker, preview seed), github

 HOST EDGES (outside both zones)
 deployment      stages, domains, placement, database wiring and the Worker tags that apps use to bind to each
                 other. Worker entry points, the core's Mailer Worker adapter, the desktop main process and build
                 scripts import it. Its database modules use db. Its Worker tags import types from
                 notifications-shared.
```

Each package exists for one of four reasons:

- **Zone.** Browser-safe code never imports db, runtime-server or core.
- **Executor.** Domain holds what the server runs now and a local-first client will run later. A capability's `index.ts` stays pure for UI bundles; `operations.ts` holds `*Operations` and `*LookupRepository`; `ports.ts` holds the write repository ports each executor implements.
- **Public surface.** Protocol is what a client and the server's edge need, and code below the edge must not: the RPC contracts and the wire snapshots. UI code imports per-group subpaths (`@recount/protocol/rpc/<group>`). Queries and Operations do not know the transport: only runtime-server's edge folders (`src/http`, `src/rpc`, `src/mcp`) import protocol or serve requests, and lint holds that line. `src/auth` may import only `@recount/protocol/oauth`: the OAuth facts that the authorization server and the resource servers share ([oauth.ts](../packages/protocol/src/oauth.ts)). Every door into the server then reaches the same Queries and Operations.
- **Leaf consumers.** Kernel serves code that needs IDs, actors or `Transaction` without entities: db, notifications, landing and the desktop main process.

`recount/import-ownership` lists every allowed edge of each package and app in one table, and a test keeps that table equal to their `package.json` dependencies. A second table lists the edges that only tests use, such as the core's tests to the PostgreSQL harness of db. Knip does not refuse a production import of a devDependency, so lint holds that line. Apps never import each other: when one Worker binds to another, both import its tag from `@recount/deployment/workers`. Only `stacks` imports apps, through their `./worker` entry points. The root workspace holds only development tools, so every workspace declares what it uses, and TypeScript refuses an import that it does not declare. The table covers `packages/` and `apps/`; knip checks the declared dependencies of `stacks` and `tools`.

A capability's `index.ts` serves browser and protocol consumers. It exports entities, value objects, Commands, errors and pure rules, never `*Operations` or repository ports. Its `operations.ts` exports `*Operations` and `*LookupRepository`. Its `ports.ts` exports the repository ports that adapters implement. Each name has one entry point. Runtime `adapters.ts` exports concrete implementations. Execution-root and test `composition.ts` files wire dependencies. Import other capabilities through public entry points, `/operations`, `/ports` or `/adapters`. Production modules do not import test support: fixtures (values), seeds (stored rows) or harnesses (resources with a lifetime). The [preview database seed](../stacks/recount/preview-database/seed.ts) is the one production importer of seeds.

Each capability uses the same paths. For Time Entry, these are the [domain operations](../packages/domain/src/time-entry), [runtime adapters and queries](../packages/runtime-server/src/capabilities/time-entry), [read contract](../packages/protocol/src/rpc/time-entry.ts), [read handlers](../packages/runtime-server/src/rpc/time-entry.ts), [Command dispatch](../packages/runtime-server/src/command/workspace-command-dispatcher.ts), [UI state](../packages/app-ui/src/atoms/time-entry.ts), and [tables](../packages/db/src/schema/time-entry.ts).

## Subdomains

Recount competes on two core subdomains. Spend design effort and tests there first. Keep the supporting subdomains simple and stable. Reuse a product or library for the generic ones.

| Subdomain | Kind | Modules |
| --- | --- | --- |
| Work Reconstruction: Screen Capture, Recorded Activity, Work Suggestions, Daily Review | Core | desktop `recorder`, `work-suggestions`, `daily-review` |
| Project Economics: Hourly Rates, Project Budgets, Spend and reports | Core | `billing`, `budget`, `spend`, app-ui `reports` |
| Time Tracking: Time Entries and Corrections | Supporting | `time-entry` |
| Work Catalog: Projects, Clients, Activities | Supporting | `project`, `client`, `activity` |
| Workspace and membership: Workspace Members, roles, invitations, Files | Supporting | `workspace`, `workspace-member`, `workspace-invitation`, `file`, kernel `permission.ts` |
| Switching: Imports and links | Supporting | `import`, `connector` |
| Integrations | Supporting | `integration`, `connector` |
| Identity, mail, file storage, encryption | Generic | `identity`, `auth`, `notifications`, `file-storage`, `encryption` |

Time Tracking is the hub that both core subdomains read and write, but recording an interval does not set Recount apart. Sync and idempotent responses are architecture that every subdomain uses, so they are not a subdomain.

## Vendors

Accept vendor lock-in when it simplifies the system. Before building infrastructure, check products that the pinned Alchemy version supports, starting with Cloudflare, then other Alchemy providers. Keep vendor SDKs at application and infrastructure edges. Add portability abstractions only for a specific requirement.

## Type ownership

Put a type in the package that owns its meaning, not in the package that is shared by the most callers.

- Kernel holds vocabulary that no capability owns: IDs (also external IDs), formats such as `EmailAddress` and `Weekday`, the execution ports, and the Command builder `WorkspaceCommand`. `WorkspaceRole` is in kernel because `WorkspaceActor` carries it.
- A closed set that grows with the product goes in its capability, for example `IntegrationProvider` in `domain/connector`.
- Protocol contracts build responses from domain entity and leaf schemas, imported through each capability's entry point. The client decodes once, in the RPC client, and the UI types from the contract. A protocol copy would not isolate released builds: they decode with the domain rules compiled into them. Stability comes from reviewing the wire, not from a second spelling. Reuse is safe because entities carry checks only on their fields and value objects, which travel with them. Every RPC sends domain errors directly, and the sync contract also uses domain Commands, with stable tags and additive rejection sets. Every Command a client can cause lives in domain. A protocol test checks that every domain Command is registered in either `SyncCommand` or `ServerOnlyCommandRpcs` and declares its errors. Whoever causes a Command makes it, ids included, and the server only decodes it. [ADR-0012](adr/0012-two-write-lanes-and-idempotent-responses.md#wire-compatibility) owns compatibility and the required pre-release tests. Keep the contract readable by supported clients. For a breaking read-contract change, raise the minimum client version; a frozen copy of one shape is the exception.

## Operations

The public operations of a capability own its writes. They load through narrow repository ports and enforce policy. `prepare` may check access and read outside the lock; changes happen inside the caller's locked transaction. The tag-keyed types `WorkspaceSyncOperationsOf` and `WorkspaceServerOnlyOperationsOf` map each Command tag to its Operation. A Sync Operation receives the Command as its payload. The `prepare(command)` callback supplied to the Server-only Operation builder receives the Command. Its `apply(command, context)` callback receives the Command and a context with `dispatch` and, after preparation, `prepared`. The dispatcher calls `prepare(command)` and then the returned `apply({ dispatch })`. The returned function already captures the Command and prepared value. Without `prepare`, the dispatcher-facing `apply` takes `(command, { dispatch })`. The service that holds these Operations is named for its lane: `<Capability>SyncOperations` in domain and `<Capability>ServerOnlyOperations` in runtime-server. A pushed Sync Command and a nested Sync Command dispatched by a Server-only Command on behalf of the same Workspace Member run the same operation ([ADR-0008](adr/0008-authoritative-capability-operations.md)). A service named only `…Operations` runs no Command and has named methods. An RPC handler calls it for a plain RPC that writes: `WorkspaceCreationOperations`, `WorkspaceInvitationRecipientOperations`, `UserPreferencesOperations` and `SupportOperations`. Or another Operation calls it for a step that no surface sends: `WorkspaceMemberCreationOperations`, `SessionOperations` and `LinkOperations` take the value they write, such as a `ClientLink`. Server-only Operations (integrations, imports, invitations, membership) and these services live in runtime-server; Commands live in domain.

- Repository ports hold only what the operations need. Runtime query services own the caller-facing reads ([ADR-0002](adr/0002-command-side-repositories-and-runtime-owned-reads.md)). `insert` and `update` return the persisted entity. Later logic uses that entity. For an entity with variants, the write is generic and returns the variant that it got (`WorkspaceMemberRepository.update`).
- Add a repository or lookup method only when callers need different rows. Do not add a method for each variant of an entity.
- A repository keeps the partition of rows the actor may touch: every Workspace repository filters on the Workspace, and `TimeEntryRepository` also on the actor's `timeEntryScope`. A row outside the partition reads as not found, and a new row outside it fails with `AuthorizationError`. An update that moves a row out of the partition is a defect, because no domain transition does it. Operations hold rules about a record's state, never about who may touch it.
- Every transaction that changes the data of a Workspace holds the write order of that Workspace. `WorkspaceTransaction.withTransaction` takes it for a `WorkspaceActor` and verifies active membership and role under the lock; `Transaction.withTransaction` takes it for `UserActor` flows before Workspace membership exists. The transactions of one Workspace then run one at a time. Thus no other write can change an entity between a repository read and the write that follows, and two concurrent edits of different fields do not lose a change. No repository locks a row.
- Data that one User owns (User Preferences, Sessions) has no write order, and its Operations open no transaction.
- Capability dependencies stay acyclic. A capability uses only the public surface of a lower capability: its entities, operations, lookup port and exported pure rules. A coordinator (an Import, Workspace creation, invitations) sits above the capabilities that it coordinates. A lower capability never imports it.
- An operation reads only through its own repositories and the lookup ports of other capabilities, inside its transaction. A write to another capability calls the owning operation (`WorkspaceMemberCreationOperations.admit`), not its repository. An operation never uses a query service.
- A query service reads with its own SQL. It can join the tables of other capabilities. It does not use operations, repositories or lookup ports.
- The `connector` capability is what Imports and Integrations share: one connector per Integration Provider (its API client and credentials), External Scopes, and the links from local records to external ones. `integration` and `import` build on it and never import each other's internals.
- A preview of an operation is a query. It shares the decision with the operation as a pure function, not the reads. Each side reads its data in its own way and gives it to that function, so both agree.
- The owning capability owns the state of its entity and its transitions, for example `archivedAt` and `archiveClient`. The capability that makes a new link owns the eligibility rule and its error. For example, Project owns "an archived Client gets no new Projects" (`ClientNotAssignableError`). The owner does not expose lists of eligible records, because eligibility depends on the action. When a second place must make the same decision, the owner of the rule exports it as a pure function (`canAssignClient`), and both places use it.
- The Project and Activity lookups expose `getById`, and `ClientLookupRepository` also exposes `listByIds` for batch import planning. For a missing ID or an ID from another Workspace, `getById` returns the owner's NotFound error. An archive at the same time gives the same result as an archive just after the operation, and the archive rules permit that state. A concurrent delete fails on the foreign key.
- Entities and transitions are pure. [ADR-0004](adr/0004-command-applicability-and-schema-construction-vocabulary.md) gives the construction vocabulary: decode at edges, `.make` inside, `.make` for Commands built from a decoded payload and `.makeEffect` for Commands built from other input, and a sparse `Patch` merged into the stored entity before `.make` validates it. [ADR-0014](adr/0014-invariants-live-on-values.md) says where each invariant lives.

`recount/capability-roles` checks repository, query and Operation boundaries. [Adding a Command](#adding-a-command) lists the rules that keep Commands behind their dispatchers.

## Persistence

Three kinds of port use the database. Each kind knows a different amount.

| Port | Serves | Returns | Knows |
| --- | --- | --- | --- |
| Repository (`XRepository`) | the Operations of its capability | whole entities | its table and the actor's partition |
| Lookup (`XLookupRepository`) | the Operations of other capabilities | entities or one small fact | its tables and the scope that it gets |
| Query service (`XQueries`) | the RPC handlers of a screen | views | all tables, joins and read permissions |

- A repository reads only its own table. A fact that needs the table of another capability is a lookup method, also when its own capability asks (`findUser`).
- A lookup reads its scope from the actor, like a repository: `getById(id)`, never `getById({ workspaceId, id })`. A flow that runs before the User has Workspace access uses a lookup scoped to the User (`SelfWorkspaceMemberLookupRepository.findByWorkspace`).
- A repository decodes rows and does not decide. A method can hold a `where`, never an `if` about what a row means. `listActive` is a filter. "The Workspace Member that an email can claim" is a rule, so a pure domain function decides it (`findWorkspaceMemberForEmail`).
- Change an entity in three steps: load the whole entity, apply a pure domain transition, save the whole entity. `update` sets every column of the entity. Do not add a method that sets one column, such as `deactivate(id)`.
- An invariant lives on the smallest value that can break it ([ADR-0014](adr/0014-invariants-live-on-values.md)). The shape of one field is a check on that field, with a brand. Fields with a rule between them are one value-object field that carries the check (`Spend.period`, `TimeEntry.interval`), and a Patch replaces that field whole. States that cannot coexist are union variants. An entity struct has no `.check` of its own, so spreading `.fields` into a Command, a form, a row codec or a protocol view loses nothing.
- A rule that a Command breaks on its own is a schema rule, and the Command fails to decode. A rule that a Command breaks only together with stored state or another entity is a typed refusal that the Command lists in `rejects`.
- A transition holds the rule that can refuse it. It takes a variant that only the check gives (`PendingWorkspaceInvitation`), or it returns the new entity or the refusal (`leaveWorkspace`, `claimWorkspaceMember`). Do not export a rule and a transition that a caller must remember to pair.
- The Patch schema of a Command names the fields that the Command can change. The repository does not repeat that list.
- The domain Schema is the mapping, because entity keys are column names. A read decodes the row, and a write sets the entity. There is no DTO layer.
- When a column type differs from the entity, the adapter's `x-row.ts` in runtime-server holds the codec. Examples are `Date` columns (`ProjectRow`), a target stored as two columns (`HourlyRateRow`) and a value object stored as two columns (`TimeEntryRow`). A codec that changes the shape ends in `Schema.decodeTo(Schema.toType(Entity))`, so the read checks the value objects. Domain holds no row schema.
- User Preferences merge a patch in one statement, because User data has no write order. Better Auth owns the Session row, so `SessionRepository` sets only the column that Recount adds.
- A Query service writes the SQL of its own read model, the view one or more screens show, and can join any table. It can also call the Query service of another capability for a view that capability already owns and guards, such as rates and currency from `BillingQueries` in `BudgetQueries`, but never to reuse its rows. Each Query service writes its own select. A row codec or SQL condition that several of them share lives in the capability that owns the table (`SpendRow`, `TimeEntryRow`, `timeEntriesInScope`). Each still checks the read permission of its own view. Operations never call a Query service.
- Check constraints, unique indexes and foreign keys repeat the invariants as the last guard. The repository turns a violation into the owner's error (`ProjectInUseError`).

## Write path

New to Commands? Read [how a write works](guides/how-a-write-works.md) first: it follows three writes from the screen to the row and back.

Clients write synced Workspace data through `sync/push`, and invoke online-only workflows through Server-only Command RPCs. [ADR-0012](adr/0012-two-write-lanes-and-idempotent-responses.md) owns the lanes, the envelope, idempotent responses, outcomes, delivery and wire compatibility. Kernel keeps its part of the path in `command.ts`, and domain, runtime-server and app-ui in a `command/` folder. The path, by package:

- **Kernel** ([command.ts](../packages/kernel/src/command.ts)): the Command builder `WorkspaceCommand`, its type `WorkspaceCommandSchema`, the Operation builder `makeWorkspaceSyncOperation` (which reads the `WorkspaceActor` it checks access against from its layer, so no caller passes one) with its tag-keyed type `WorkspaceSyncOperationsOf`, `IdempotencyKey`, `IdempotencyConflictError`, and `IdempotencyExpiredError`.
- **Domain** ([command/](../packages/domain/src/command)): the registries `SyncCommand` and `ServerOnlyCommand`, which gather what each capability's `sync-commands.ts` and `server-only-commands.ts` export. `WorkspaceCommand` and `workspaceCommandsByTag` join the two lanes. `commandEnvelopeOf` and `makeCommandEnvelope`, the maker of a Server-only Command's `idempotencyKey`, wrap a Server-only Command. `CommandResultOf` and `CommandRejectionOf` type a Command's result and rejection. `SyncCommandOperations` (`@recount/domain/command/operations`) spreads the Sync Operations of every capability and applies a Sync Command by its tag.
- **Protocol**: [SyncRpcs](../packages/protocol/src/rpc/sync.ts) defines `sync/push` (taking one `idempotencyKey` and 1 to 100 Sync Commands), `SyncPushOutcome` (`Applied` with flattened JSON results per tag, or `Rejected` with the stopping index) and `UnknownRejection`. [server-only-command-rpc.ts](../packages/protocol/src/rpc/server-only-command-rpc.ts) builds a Server-only Command RPC (`serverOnlyCommandRpc`), whose payload is the envelope. [rpc/index.ts](../packages/protocol/src/rpc/index.ts) splits `QueryRpcs`, `ServerOnlyCommandRpcs` and `SyncClientRpcs` for clients and merges them into `AppRpcs` at the server edge. Every other RPC is a plain `Rpc.make`.
- **Runtime-server** ([command/](../packages/runtime-server/src/command)): `WorkspaceCommandDispatcher` is the one door for a Workspace Command. The `sync/push` handler hands it `{ idempotencyKey, commands }` (`dispatchSyncGroup`), and `serverOnlyCommandRpcHandler` hands it the envelope of one Server-only Command (`dispatchServerOnly`). It spreads the Server-only Operations of every capability, each built with `makeWorkspaceServerOnlyOperation`. Each transaction verifies active membership and role under the Workspace lock before lookup. A Server-only Command with `prepare` first looks up its response under the lock, then checks access and prepares outside it on a miss. After either a prepared value or a typed preparation failure, it locks and checks again; a hit returns the stored response, while a miss applies only when preparation succeeded. A successful apply stores the response; a failed apply rolls back without storing one. Other Commands use one locked lookup, then check access and apply on a miss; only a successful apply stores the response. `IdempotentResponses` stores encoded JSON responses in `idempotent_responses` with a 7-day default lifetime or the signed URL's expiration for `file/CreateFile`. It ignores excess properties on decode. Nested Sync Commands dispatched inside a Server-only Command write no idempotent response rows of their own. [WorkspaceTransaction](../packages/runtime-server/src/execution/workspace-transaction.ts) takes the Workspace advisory lock for a `WorkspaceActor` and verifies membership and role under it; only `WorkspaceCommandDispatcher` opens it. The [Transaction adapter](../packages/db/src/transaction.pg.ts) sets `lock_timeout` (`2s` for each lock wait) and `statement_timeout` (`30s`), takes the write order, and maps lock timeouts (`55P03`) to `WorkspaceBusyError`.
- **App UI** ([command/](../packages/app-ui/src/command)): a screen writes through `useMutate`, which calls `CommandClient`. It sends a Sync Command, or the Sync Commands of one save, through `CommandOutbox`, which generates one `idempotencyKey` per push and pushes one group at a time per Workspace, and a Server-only Command as its own RPC. `CommandRpcClient` calls `ServerOnlyCommandRpcs` and `SyncClientRpcs`, while `AtomRpcClient` calls `QueryRpcs`. `deliverUntilKnown` retries the same request of either lane with its `idempotencyKey` and times out each attempt. Then the mounted queries of that Workspace refresh.

Imports dispatch the owner Sync Commands (`CreateClient`, `CreateProject`) from their `apply` and write external links through the connector's `LinkOperations` in one all-or-nothing transaction.

- The transaction boundary is the code that something outside calls: it owns the transaction, and the code it calls opens none. For a Workspace Command that is `WorkspaceCommandDispatcher`, the only caller of `WorkspaceTransaction.withTransaction`. A Server-only Command schedules work such as mail with the kernel `AfterCommit` port, which runs it at most once, after the transaction commits, through `SqlClient.afterCommit`. Two plain RPCs run for a User who is not yet a member of the Workspace they lock, so their Operations methods open `Transaction.withTransaction` themselves: `WorkspaceCreationOperations.createWorkspace` (`workspace/create`) and `WorkspaceInvitationRecipientOperations.acceptWorkspaceInvitation` (`workspace-invitation/accept`). Sync and Server-only Operations open no transaction, because only the dispatcher runs them.
- A `withTransaction` inside another is a defect. In tests, a write to Workspace data whose transaction does not hold that Workspace's write order fails, so a caller that forgets it fails its tests (`packages/db/tests/harness/write-order-guard.ts`).
- A Command is its tag and its own fields. It declares the errors it `rejects` and its `success`, the schema of what its Operation returns when it applies. Every id in a Command is named for its entity (`activityId`, never `id`); the builders refuse a field named `id`, so `id` means an entity's own id and `idempotencyKey` names the delivery. A Sync Command is complete: the client sets the IDs and times. Do not read the clock or make an ID inside a domain Operation when the value belongs to the Command.
- A write that runs under a `UserActor` alone (Workspace creation, accepting an invitation, User Preferences) is a plain RPC, not a Command. Its caller has no membership for the dispatcher to check, or its data belongs to no Workspace. Its handler calls a named method of an Operations service, and the server makes its ids.
- A Server-only Command Operation may read the clock. The client cannot apply its Command, and the server owns times such as an invitation's expiry.
- An unexpected defect fails a request as `InternalServerError`, so the client retries safely with the same `idempotencyKey`.

### Adding a Command

- A Sync Command: export it with `lane: "sync"` from the capability's `sync-commands.ts`, which registers it in `SyncCommand`, and the compiler demands its Operation under its tag in the capability's `<capability>-sync-operations.ts`. `sync/push` and the dispatcher pick it up from the registry.
- A Server-only Command: export it with `lane: "server-only"` from the capability's `server-only-commands.ts`, which registers it in `ServerOnlyCommand`. The compiler then demands its Operation, built with `makeWorkspaceServerOnlyOperation`, under its tag in the capability's `<capability>-server-only-operations.ts`, which the dispatcher spreads. Its RPC is `serverOnlyCommandRpc(command)`, and its handler is `serverOnlyCommandRpcHandler`.
- Not a Command: a write that runs under a `UserActor` alone, or a Workspace RPC that changes no Workspace data. Declare it with `Rpc.make` and a kebab-case tag, as `workspace/create` and `support/send-message` are. Its handler calls a named method of a plain `…Operations` service.

The dispatcher looks up each Command Operation by tag. See [Operations](#operations) for the distinction between author callbacks and the dispatcher-facing `prepare` and `apply` signatures. `recount/import-ownership` lets only `src/command/`, the execution layers, domain's `SyncCommandOperations` and tests import a service that runs Commands (a runtime-server capability also imports its own), lets only `src/command/` and `src/execution/` import `WorkspaceTransaction`, and lets only `WorkspaceTransaction` and the two Operations services that lock a Workspace for a User who is not yet its member (`WorkspaceCreationOperations`, `WorkspaceInvitationRecipientOperations`) use the kernel `Transaction`. `recount/capability-roles` keeps `UserActor` out of a file that reads `WorkspaceActor`. In app-ui, the `AtomRpcClient` that atoms use has no RPC that carries a Workspace Command, so an atom sends one only through `CommandClient`.

## Error channels

Typed errors are failures that a caller can act on: validation, authorization, absence and conflicts.

- Adapters turn SQL failures, row-decoding failures and impossible states into defects. A missing row keeps its domain meaning.
- `Transaction` maps PostgreSQL lock timeouts (`55P03`) anywhere in the transaction to `WorkspaceBusyError` and turns all other SQL errors into defects. Typed failures and defects both roll back.
- An error is defined by the package that owns its meaning. Each RPC lists the domain errors it may return, and handlers let them through unchanged (`recount/import-ownership`, `recount/no-protocol-errors`; `@recount/protocol/rpc/sync` defines only `UnknownRejection` for unrecognized future rejection tags). The RPC server decodes the payload before any middleware or handler runs, so handlers map nothing. A malformed payload therefore fails as an unlogged defect, before authentication: only a client that skipped the schema sends one. Domain errors carry no HTTP status. The public API catalogue will answer a malformed payload with `400` and give each domain error it returns a status in one map keyed by error tag. `BadRequest` means the Workspace header is missing or malformed; `WorkspaceAccessDeniedError` means the caller is not an active member of the Workspace; `WorkspaceBusyError` means a lock wait timed out or the caller's role changed mid-request; `AuthorizationError` means their role lacks the permission or an authorization rule about the record or recipient refused the action. On the `mcp` door, it also means that the grant table does not list the RPC or a Sync Command of the push, or that the grant lacks the scope. The sync contract sends the domain errors of rejected Commands as they are. The RPC defect middleware logs the defect and returns a sanitized `InternalServerError`.

## Server execution

The server has one RPC door for each Surface. The path decides the door, because an RPC message can carry its own headers. Both doors serve the same handlers.

- The `app` door (`/rpc`) serves `AppRpcs`. Its middleware authenticates the session cookie or the desktop bearer token through `SessionAuthentication` ([app-door.ts](../packages/runtime-server/src/rpc/middleware/app-door.ts)).
- The `mcp` door (`/rpc/mcp`) serves `McpRpcs`: the same RPCs behind `OauthGrantRpcMiddleware` ([mcp-door.ts](../packages/runtime-server/src/rpc/middleware/mcp-door.ts)). It accepts only a Bearer OAuth access token, which `OauthAccessTokenVerifier` verifies with the server's own keys. It refuses a DPoP-bound token, because it cannot check the proof. On each call, `OauthConsentResolver` checks that the User's consent and the client still exist, so a revoked consent or a disabled client ends the grant before the token expires. The consent caps the scopes, because it is the User's current decision and a refreshed token keeps the scopes of the original grant. The consent of a client covers both MCP resources, so when the User connects `/mcp/readonly` with a client, that client's earlier `write` token loses `write`. To get `write` back, the User authorizes `/mcp` again. It answers each RPC of a User with `Unauthorized`. Before a handler runs, it refuses each RPC and Sync Command that the [grant table](../packages/protocol/src/rpc/oauth-grant-access.ts) does not list, and it requires each permission that the table lists. Its `WorkspaceActor` has an `OauthGrant` authorization and the `mcp` Surface. Nothing in the request sets the Surface.

On the `app` door, session middleware provides a trusted `UserActor` (User ID, name, email, verification, Session ID) to the RPCs of a User. Workspace middleware provides only a `WorkspaceActor` (Workspace, membership ID, role, a `Session` authorization and the `app` Surface), so a Workspace RPC never reads the `UserActor`. Handlers wrap each invocation once in `withUserExecution` or `withWorkspaceExecution`. These build a fresh `userExecutionLayer` or `workspaceExecutionLayer`, which requires only `WorkspaceActor`, never `UserActor`: a Workspace Operation reads facts about the acting person from their User, not from the session ([ADR-0005](adr/0005-request-scoped-workspace-execution.md)). Stateless services such as external provider clients and `ImportReader` are built once in `coreHttpLayer` (`statelessCapabilitiesLayer`). Services capture the actor they need when they are built. Workspace-bound repositories stay private and keep the verified Workspace predicate. Commands do not carry caller-supplied authority.

The execution scope follows authority. To create a Workspace or accept an invitation, `UserActor` is sufficient. Workspace Permissions decide what each Workspace Role may do ([ADR-0013](adr/0013-workspace-permissions.md)). Operations enforce them and the capability-specific checks. Internal callers use the trusted actor again. There is no bypass flag.

runtime-server builds two HTTP servers, and each has one Worker host:

- [`coreHttpLayer`](../packages/runtime-server/src/http/core-http-layer.ts) is the core: routes, both RPC doors, Better Auth and services. The private [core Worker](../apps/core/src/worker.ts) is its host. It supplies the Cloudflare adapters for its ports in `@recount/runtime-server/ports` (R2 file storage, rate limits), the Mailer binding and the secrets. It runs next to the database. The core applies no CORS, because no browser calls it. A [Bun host](../apps/core/AGENTS.md#bun-host) of the core proves that it runs off Cloudflare. It is not a production host.
- The [client API Worker](../apps/client-api/src/worker.ts) serves the apps. It forwards an exact list of paths to the core through a service binding, without decoding them, and answers every other path with 404. Thus the `mcp` door is not public on it. It owns cookie CORS.
- [`mcpHttpLayer`](../packages/runtime-server/src/http/mcp-http-layer.ts) is the MCP server: the MCP resources and their protected resource metadata. The [MCP Worker](../apps/mcp/src/worker.ts) is its host on its own subdomain ([ADR-0015](adr/0015-mcp-server-design.md#host)). It supplies the Dynamic Worker code executor and the MCP call rate limit. It does not call the core yet: it builds its own server with Hyperdrive and the placement hint.

The core and MCP Workers build their server for each invocation, locally and in production. Thus their database pools live in the event scope, also for streamed responses. Both use the same Hyperdrive configuration. In production, Hyperdrive owns the reusable connections. Locally, it connects directly to Docker PostgreSQL. Effect SQL owns the Drizzle pool. In the core, Better Auth owns a separate node-postgres pool on the same URL.

## Host capabilities

Shared UI depends on browser-safe contracts in `packages/app-ui/src/host`. Web and desktop supply the adapters. Electron, IPC and OS access stay in desktop.

| Name | Responsibility |
| --- | --- |
| **Recorder** (`apps/desktop/src/main/recorder`) | Main-process service. Owns Screen Capture and local history for the process lifetime. |
| **RecordingEngine** (`recorder/recording-engine.ts`) | Port for capture and history. One RecordingEngineSession serves history and acquires scoped CaptureSessions. |
| **Recorded Activity** (`packages/app-ui/src/host/recorded-activity.ts`) | Host capability for capture controls and captured history. Not related to the Activity classification of a Workspace. |
| **Work Suggestions** (`apps/desktop/src/main/work-suggestions`) | Local evidence preparation, interval construction, classification validation and reviewable proposals. |
| **Daily Review** (`packages/app-ui/src/host/daily-review.ts`) | Host capability for daily review settings, the open Workspace that background runs use, and the day a reminder asks to open. |
| **Work Classifier** (`native/work-classifier.swift`, `apple-work-classifier.ts`) | Private on-device model adapter. Chooses existing Project and Activity IDs, or unknown. |

The Time Entry capability owns accepted Time Entries. It does not own capture or inference. When the user approves a Work Suggestion, only the edited Time Entry fields go through the normal create mutation. Evidence and model output do not leave the device. Refer to [the desktop guide](../apps/desktop/AGENTS.md).
