# Shared Core Architecture

## Summary

The current architecture is close to supporting a shared core that runs on both client and server, but it is not there yet.

The promising part is the dependency shape:

```txt
@recount/core
  <- packages/modules/*
    <- @recount/runtime-server
    <- @recount/runtime-client
      <- @recount/interface
```

`@recount/core` defines primitives, branded IDs, errors, and `EntitySchema`. Domain modules such as `@recount/project` and `@recount/workspace` define entities and Effect services. Runtime packages provide adapters.

That shape can support shared optimistic client updates and authoritative server updates. The main change needed is conceptual: the shared modules should own domain transitions, not just validated repository calls.

Today, most module methods look like this:

```txt
validate/create entity -> repository.insert(...)
```

For a shared optimistic/authoritative architecture, the module should look more like this:

```txt
interpret command -> check deterministic rules -> produce changeset -> runtime applies changeset
```

The client runtime can apply the changeset to local cache optimistically. The server runtime can apply the same changeset to the database after loading trusted context and authoritative state.

## What Fits Today

### `@recount/core`

`packages/core` is already a good foundation for shared code:

- Branded IDs live in `packages/core/src/ids.ts`.
- Shared primitives live in `packages/core/src/primitives.ts`.
- Shared error types live in `packages/core/src/errors.ts`.
- `EntitySchema` in `packages/core/src/entity-schema.ts` already supports entity variants such as `entity`, `create`, `patch`, and `draft`.

This is useful because commands, patches, optimistic drafts, and authoritative entities need to share the same validation vocabulary.

### Domain Modules

Packages under `packages/modules/*` are already mostly runtime-independent.

For example, `ProjectModule` depends on `ProjectRepository`, not directly on Postgres or Drizzle. This is a useful seam because different runtimes can provide different adapters:

- Server adapter: persist to Postgres.
- Client adapter: apply to cache, local store, or pending mutation queue.
- Test adapter: in-memory state.

This is exactly the kind of seam that can enable shared behavior.

### Runtime Server

`packages/runtime-server` is the right place for authoritative adapters.

For example, `projectRepositoryLayer` adapts `ProjectRepository` to Drizzle/Postgres. That is the correct direction: modules define the interface, runtime-server provides the implementation.

### Runtime Client

`packages/runtime-client` exists, which is useful as a destination for client-side adapters.

However, it currently depends on `@effect/sql-pg`, `pg`, and `drizzle-orm`. For the target architecture, this package should be browser-safe. It should provide cache, transport, optimistic queue, and reconciliation adapters, not database adapters.

## Main Gap

The current module seam is close, but it is too persistence-shaped.

For example, `ProjectModule.createMany` currently validates project creates, builds project entities, and inserts them through a repository. That is useful, but it does not yet describe enough for thorough optimistic updates.

A robust optimistic update flow needs the shared module to answer:

- What command is being performed?
- What state does the command need?
- Which checks are deterministic and can run on both client and server?
- Which checks require authoritative server state?
- Which entities are created, updated, archived, or deleted?
- Which result should the client apply optimistically?
- How should the optimistic result reconcile with the authoritative server result?

Repositories alone do not answer those questions. They say how to persist or fetch state, not what the domain transition means.

## Target Architecture

The target architecture should be command-centered.

```txt
UI
  -> dispatch command

runtime-client
  -> derive untrusted actor context from client state
  -> load known local state from durable client storage
  -> run shared module
  -> apply returned changeset optimistically to durable client storage
  -> send same command to server

runtime-server
  -> derive trusted actor context from auth/session/database
  -> load authoritative state from database
  -> run same shared module
  -> enforce permissions and invariants
  -> commit returned changeset transactionally
  -> return authoritative result

runtime-client
  -> reconcile by commandId
  -> confirm, replace, or roll back optimistic changes
```

The important distinction is that the client should not "run the server". The client runs a predictive version of the same domain transition with incomplete and untrusted facts. The server runs the authoritative version with trusted context, complete state, and transactional persistence.

Not every command should run optimistically. Each command should have an explicit execution policy:

- Optimistic: the client can predict and persist a local changeset before the server responds.
- Server-only: the client sends the command to the server and shows a loading state until the authoritative result returns.
- Hybrid: the client applies a small safe local effect immediately, but waits for the server for the full result.

## Example: Command Shape

Instead of a module method shaped only around persistence:

```ts
createMany({ workspaceId, projects });
```

Prefer explicit commands:

```ts
export type ProjectCommand =
  | {
      readonly type: "project.createMany";
      readonly execution: "optimistic";
      readonly commandId: CommandId;
      readonly workspaceId: WorkspaceId;
      readonly projects: ReadonlyArray<{
        readonly id: ProjectId;
        readonly name: string;
        readonly isBillable?: boolean;
      }>;
    }
  | {
      readonly type: "project.rename";
      readonly execution: "optimistic";
      readonly commandId: CommandId;
      readonly projectId: ProjectId;
      readonly name: string;
    }
  | {
      readonly type: "project.archive";
      readonly execution: "serverOnly";
      readonly commandId: CommandId;
      readonly projectId: ProjectId;
    };
```

The command should include a stable `commandId` for reconciliation. Creates should usually include stable client-generated IDs, such as `ProjectId`, so the optimistic entity and authoritative entity have the same identity.

If IDs are generated separately on the client and server, reconciliation becomes much harder because the client needs an ID mapping after every create.

## Example: Module Interface

A shared module interface could be shaped around handling commands:

```ts
export interface ProjectModuleShape {
  readonly handle: (
    command: ProjectCommand
  ) => Effect.Effect<
    ProjectCommandResult,
    ProjectError,
    ProjectStatePort | ActorContext
  >;
}
```

The module should return a domain result, not directly mutate the database or the UI cache:

```ts
export interface ProjectCommandResult {
  readonly commandId: CommandId;
  readonly changeset: ProjectChangeset;
  readonly events: ReadonlyArray<ProjectEvent>;
}
```

The changeset can be applied by either runtime:

```ts
export interface ProjectChangeset {
  readonly projects: {
    readonly created: ReadonlyArray<typeof Project.entity.Type>;
    readonly updated: ReadonlyArray<typeof Project.entity.Type>;
    readonly archived: ReadonlyArray<ProjectId>;
  };
}
```

This gives the module a deeper interface. Callers do not need to know the exact cache keys, SQL tables, or mutation mechanics. They dispatch commands and receive changesets.

## Execution Policies

The shared command schema should make it clear whether a command is safe to run optimistically on the client.

This can be represented as metadata on the command definition rather than a user-provided field. The examples above show `execution` inline for clarity, but production code should avoid trusting the client to decide whether an action is optimistic.

Examples:

```txt
project.rename -> optimistic
project.createMany -> optimistic
project.archive -> maybe server-only
billing.upgradePlan -> server-only
workspace.delete -> server-only
invite.accept -> hybrid or server-only
timeEntry.start -> optimistic
timeEntry.submitForApproval -> server-only
```

The client runtime should branch based on this policy:

```txt
Optimistic command:
  run shared module locally
  persist local changeset
  enqueue command
  render updated state immediately
  reconcile with server later

Server-only command:
  do not run local domain transition
  mark command as in-flight
  show loading/pending UI
  send command to server
  apply authoritative result when it returns

Hybrid command:
  apply only a safe local marker
  send command to server
  replace marker with authoritative result
```

This avoids forcing every action into the optimistic path. Some actions are server-only by design because they depend on external systems, sensitive permission checks, billing state, irreversible destructive effects, or complex authoritative invariants.

Server-only commands should still use the same command vocabulary and server module path. They simply skip the client-side predictive transition.

## Example: Runtime Adapters

The module should depend on ports for state and context, not concrete storage.

```ts
export interface ProjectStatePortShape {
  readonly getProject: (
    id: ProjectId
  ) => Effect.Effect<
    Option.Option<typeof Project.entity.Type>,
    RepositoryError
  >;

  readonly listProjectsForWorkspace: (
    workspaceId: WorkspaceId
  ) => Effect.Effect<
    ReadonlyArray<typeof Project.entity.Type>,
    RepositoryError
  >;
}
```

Server adapter:

```txt
ProjectStatePort -> Postgres/Drizzle queries
ProjectCommitPort -> Postgres transaction
ActorContext -> Better Auth session + database membership lookup
```

Client adapter:

```txt
ProjectStatePort -> SQLite/IDB/local store
ProjectCommitPort -> durable optimistic write + cache notification + network request
ActorContext -> cached session/workspace membership snapshot
```

Test adapter:

```txt
ProjectStatePort -> in-memory maps
ProjectCommitPort -> in-memory changeset application
ActorContext -> explicit test fixture
```

## Example: Optimistic Flow

Creating projects could work like this:

```ts
const command = ProjectCommand.createMany({
  commandId: CommandId.generate(),
  workspaceId,
  projects: [
    {
      id: ProjectId.generate(),
      name: "Website redesign",
      isBillable: true,
    },
  ],
});

await clientRuntime.dispatch(command);
```

`clientRuntime.dispatch` would:

1. Run the shared `ProjectModule` with client adapters.
2. Apply the returned changeset to durable client storage.
3. Store the optimistic command under `commandId`.
4. Send the same command to the server.
5. Reconcile the optimistic result with the server response.

The UI does not manually patch project lists. That is the point. Optimistic behavior lives behind the runtime/module seam, not in each component. UI caches such as TanStack Query should be treated as a projection over the durable client store, not as the source of truth for optimistic state.

For a server-only command, the UI should still dispatch a command, but the runtime should not apply a local domain changeset. It should expose command status so the UI can show a loading or pending state.

## Local Persistence

The target architecture should assume that optimistic state is persisted locally on a best-effort basis.

That local persistence can be SQLite, IndexedDB, or another browser-safe durable store. The exact storage engine should be a runtime-client adapter detail, not part of the shared module interface.

This changes the client runtime from "patch a memory cache" to "commit an optimistic local transaction":

```txt
command
  -> shared module produces changeset
  -> runtime-client writes changeset to SQLite/IDB
  -> runtime-client records pending command metadata
  -> UI cache/subscriptions are notified from local storage
  -> runtime-client sends command to server
```

The local database should probably store at least:

- Materialized entity tables or object stores used by the UI.
- Pending commands keyed by `commandId`.
- Optimistic changeset metadata for reconciliation or rollback.
- Last known server revision/cursor per sync scope.
- A local schema version.

The schema version does not need a complicated migration story at first. If the local schema version does not match the app's expected version, it is acceptable to clear the local database and resync from the server.

That policy is compatible with this architecture because the server remains authoritative. The local database is a durable projection plus a pending-command queue, not the source of truth.

The only caveat is pending offline commands. If the app clears the local database while there are unsynced commands, it must choose a product behavior:

- Drop pending commands and resync.
- Block the schema reset until pending commands are synced.
- Export pending commands before reset and replay them after rebuilding local state.

For early versions, dropping pending commands during a local schema reset can be acceptable if the product treats local persistence as best effort and communicates failure clearly when needed.

## Permissions

Permissions should be represented as shared domain concepts, but derived authoritatively on the server.

A shared actor context might look like this:

```ts
export interface ActorContextShape {
  readonly userId: UserId;
  readonly workspaceId: WorkspaceId;
  readonly role: WorkspaceRole;
  readonly permissions: ReadonlySet<Permission>;
}
```

The module can use this context for deterministic checks:

```txt
Can this actor create a project in this workspace?
Can this actor archive this project?
Can this actor edit billable settings?
```

But the server must be the source of truth for constructing the actor context:

```txt
request cookie/token -> Better Auth -> user/session -> workspace membership -> trusted ActorContext
```

The client may construct an optimistic actor context from cached user/workspace membership. That is useful for immediate feedback, but it is not trusted.

Avoid allowing callers to pass arbitrary workspace IDs without checking them against actor context. A safer command handler either takes the workspace from context or explicitly validates:

```txt
command.workspaceId === actor.workspaceId
```

## What Should Be Shared

Good shared module responsibilities:

- Entity schemas.
- Command schemas.
- Patch schemas.
- Domain defaulting.
- Deterministic validation.
- Deterministic permission checks from an actor snapshot.
- Domain transition logic.
- Changeset construction.
- Error taxonomy.
- Reconciliation metadata such as `commandId`.
- Command execution policy metadata.
- Tests for command behavior.

## What Should Stay Runtime-Specific

Runtime-specific responsibilities:

- SQL and transactions.
- Drizzle table definitions.
- SQLite/IndexedDB adapter details.
- Local schema-version checks and local database clearing.
- Better Auth integration.
- Secret/session validation.
- Server-side permission lookup.
- HTTP routes.
- Cache-library integration.
- Durable local store integration.
- React hooks and components.
- Toasts, forms, and navigation.
- Network retry/offline queue mechanics.

## Changes To Make

### 1. Export Module Services

Several module packages define services but only export entities/repositories.

For example, `packages/modules/project/src/index.ts` currently exports `ProjectRepository` and `Project`, but not `ProjectModule`.

Change indexes so callers can depend on module interfaces directly:

```ts
export { ProjectModule, ProjectValidationError } from "./project-module";
export { ProjectRepository } from "./project-repository.service";
export { Project } from "./project.entity";
```

Do the equivalent for workspace, identity, and workspace-member.

### 2. Fix Workspace Member Module

`packages/modules/workspace-member/src/workspace-member-module.ts` appears copied from the workspace module and currently references wrong names such as `Workspace`, `WorkspaceRepository`, and `WorkspaceValidationError`.

`packages/modules/workspace-member/src/index.ts` also exports `WorkspaceRepository` from a nonexistent file.

This should be fixed before building permission-aware modules, because workspace membership is central to authorization.

### 3. Make `runtime-client` Browser-Safe

`packages/runtime-client/package.json` currently depends on database/server packages:

- `@effect/sql-pg`
- `pg`
- `drizzle-orm`

For the target architecture, remove those from `runtime-client`. Replace them with client-side adapters for:

- Durable local state access, likely SQLite or IndexedDB.
- Optimistic changeset application to the local database.
- Command transport.
- Pending command queue.
- Server result reconciliation.
- Local schema-version invalidation and database clearing.

The local database should be treated as disposable. If its schema version differs from the app's expected version, clear it and resync. This keeps local persistence simple while preserving the server as the authoritative store.

### 4. Introduce Commands And Command IDs

Add command schemas per module. Commands should be serializable, validated, and stable across client/server.

Every command that can be optimistic should include:

- `commandId` for reconciliation.
- Stable entity IDs for creates.
- The minimum information needed to perform the transition.

### 5. Move From Repository Calls To Changesets

Do not make modules directly mean "insert this row" or "update this row". Make them mean "this command produces these domain changes".

Repositories can still exist, but they should not be the central abstraction exposed to UI/runtime code.

The deeper seam is the command handler:

```txt
ProjectCommand -> ProjectCommandResult
```

The runtime can then decide how to apply the result.

### 6. Add Actor Context

Expand the existing idea in `packages/runtime-server/src/auth/context.ts` into a shared actor/request context used by modules.

The server runtime should construct this from trusted data. The client runtime can construct a predictive version from cache.

### 7. Build Server Command Routes

The backend currently exposes Better Auth and health routes. Add routes that accept shared commands, run the relevant module with server adapters, and return authoritative command results.

The route should not reimplement domain logic. It should:

1. Decode command.
2. Build trusted actor context.
3. Provide server adapters.
4. Run module command handler.
5. Commit changeset.
6. Return result.

### 8. Add In-Memory Tests Around Module Interfaces

The module interface should be the test surface.

Use in-memory adapters to test scenarios such as:

- Valid project create produces expected changeset.
- Empty project name fails validation.
- Actor without permission cannot create project.
- Archived project cannot be renamed.
- Client-predictable command result matches server result when facts are the same.

These tests should not need Postgres or React.

## Risks

### Repository-Shaped Sharing

The biggest risk is sharing modules only by implementing repositories twice: once for Postgres and once for client cache.

That technically shares code, but it leaves optimistic semantics spread across repositories, UI code, and mutation handlers. The architecture will feel novel but not deep.

Prefer sharing command interpretation and changeset construction.

### Client Trust Leakage

If the same permission context is used on both client and server without distinguishing trust level, it will be easy to accidentally trust client-provided permissions.

The server must always derive actor context from trusted session/database state.

### ID Reconciliation

If creates generate different IDs on client and server, optimistic updates become fragile.

Use client-generated stable entity IDs in commands or introduce explicit server-returned ID mappings. Stable IDs are simpler.

### Shallow Interfaces

Too many repository methods can make the module shallow. Avoid exposing every persistence operation as a public seam.

A good module interface should let callers express intent with a small number of command methods and hide the mechanics inside the module/runtime adapters.

## Recommended Direction

The architecture should aim for this:

```txt
Shared module:
  command schema
  entity schema
  domain rules
  permission decisions from actor snapshot
  command -> changeset

Server runtime:
  trusted actor context
  authoritative state loading
  database transaction
  audit/logging/side effects

Client runtime:
  cached actor context
  durable local state loading
  optimistic changeset application to SQLite/IDB
  command transport
  reconciliation
  local schema-version invalidation

UI:
  dispatch commands
  render state
```

This keeps business behavior local to modules while letting the same behavior power both optimistic and authoritative updates.
