# Executor request-scoped tenant context

## Scope and source version

This note compares Executor's implementation with this proposed Recount shape:

> Runtime-server resolves authentication and Workspace access, then creates per-request tenant-scoped repository Layers. Shared command Facades consume a `WorkspaceActor` Effect service supplied by the server and by a future client runtime, rather than threading Workspace scope through each command call.

Primary source was inspected locally at Executor commit [`1d4d161d50db1fb364318e62bf284a0654bbf331`](https://github.com/UsefulSoftwareCo/executor/tree/1d4d161d50db1fb364318e62bf284a0654bbf331). Recount observations refer to the current worktree on 2026-08-28; it had unrelated in-progress changes, which this research did not modify.

## Executor pattern

### Request lifetime

Executor Cloud has a real resource-lifetime requirement beyond authorization. A Cloudflare Worker must not reuse a Postgres socket acquired in a different request. `requestScopedMiddleware` builds its input Layer inside the request handler, under an `Effect.scoped` scope, with a new `MemoMap`; it provides the resulting service Context only to that request ([`request-scoped.ts` lines 1-60](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/api/src/server/request-scoped.ts#L1-L60)).

The fresh memo map is material. `HttpRouter.toWebHandler` owns a boot-level memo map; without a request-local map, concurrent Worker requests can reuse a first request's memoized socket/layer ([`request-scoped.ts` lines 19-29](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/api/src/server/request-scoped.ts#L19-L29)).

The regression suite proves all of the following:

- `Layer.provideMerge` and `HttpRouter.provideRequest` acquire a scoped resource once at handler boot, not once per HTTP request ([`api.request-scope.node.test.ts` lines 84-120](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/apps/cloud/src/api.request-scope.node.test.ts#L84-L120)).
- The custom middleware acquires and releases separately for sequential requests ([lines 122-137](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/apps/cloud/src/api.request-scope.node.test.ts#L122-L137)).
- It also does so for overlapping requests ([lines 139-175](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/apps/cloud/src/api.request-scope.node.test.ts#L139-L175)).
- The real execution-stack composition is tested with three concurrent handles and a slow request after another request releases its handle ([lines 426-502](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/apps/cloud/src/api.request-scope.node.test.ts#L426-L502)).

### Authentication, active organization, and actor propagation

Executor's cloud request middleware authenticates to a neutral `Principal`, then creates the per-member execution stack and provides three handler-facing Effect services: `AuthContext`, `ExecutorService`, and `ExecutionEngineService` ([`execution-stack-middleware.ts` lines 162-298](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/api/src/server/execution-stack-middleware.ts#L162-L298)).

The active organization is an untrusted per-request selector, not session authority. The selector may be a URL slug or organization ID and is followed by a live membership check ([`organization.ts` lines 95-133](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/apps/cloud/src/auth/organization.ts#L95-L133)). The session resolver fails closed when the selector is absent, resolves and re-checks the selected organization, and returns its account and organization identifiers in the principal ([`workos-auth-provider.ts` lines 293-330](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/apps/cloud/src/auth/workos-auth-provider.ts#L293-L330)).

`makeScopedExecutor(accountId, organizationId, ...)` turns those resolved values into `Tenant` and `Subject` when constructing the executor ([`scoped-executor.ts` lines 238-333](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/api/src/server/scoped-executor.ts#L238-L333)). The organization is the tenant partition and the account is the acting subject; this is stated explicitly in both the factory documentation and implementation ([lines 218-228](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/api/src/server/scoped-executor.ts#L218-L228), [lines 295-301](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/api/src/server/scoped-executor.ts#L295-L301)).

### Database-enforced partitioning

This is stronger and more specialized than merely closing over an organization ID in repository methods. `createExecutor` validates that all executor tables have a required policy, creates `{ tenant, subject }` owner context, and binds it to the FumaDB handle with `withQueryContext` ([`executor.ts` lines 1663-1703](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/executor.ts#L1663-L1703)).

The owner policy has three independent axes:

- `tenant` is always required.
- `subject` permits a member's own user-owned rows plus organization-owned rows.
- `reach` can widen reads to all rows in one tenant, and `writes` can deny mutations ([`owner-policy.ts` lines 28-68](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/owner-policy.ts#L28-L68)).

The policy predicates tenant and owner/subject visibility on reads ([`owner-policy.ts` lines 89-115](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/owner-policy.ts#L89-L115)), and rejects cross-tenant or cross-subject creates and partition-changing patches ([lines 147-195](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/owner-policy.ts#L147-L195)). Schema helpers attach these checks to read/create/update/delete for every owned or tenant-scoped table ([`core-schema.ts` lines 55-125](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/core-schema.ts#L55-L125)).

Tests exercise the actual SQLite policy setup: a bound subject sees its own plus org rows but not another tenant; tenant reach remains tenant-bounded; tenant reach cannot create, update, or delete; and a normal bound context cannot write another subject's row ([`owner-policy-reach.test.ts` lines 92-317](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/owner-policy-reach.test.ts#L92-L317)). The lower-level query suite additionally verifies that policy survives transaction composition and rolls back the preceding in-transaction write when a later cross-tenant write is rejected ([`table-policy.test.ts` lines 473-564](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/fumadb/src/query/table-policy.test.ts#L473-L564)). Cloud end-to-end tests prove foreign organizations cannot list or fetch an integration, tool, connection, or secret value, and that identical slugs remain independent in each organization ([`tenant-isolation.test.ts` lines 1-140](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/e2e/cloud/tenant-isolation.test.ts#L1-L140)).

### Transaction composition

Executor's `FumaClient.transaction` uses an Effect Context reference to preserve the active transactional FumaDB handle. Nested calls pass through the existing transaction; only the outer transaction opens the database transaction and owns queued post-commit hooks ([`fuma-runtime.ts` lines 209-234](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/fuma-runtime.ts#L209-L234), [lines 293-340](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/fuma-runtime.ts#L293-L340)). The public executor captures this same transaction function during construction ([`executor.ts` lines 1694-1703](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/executor.ts#L1694-L1703)).

Tests prove core and plugin writes roll back together ([`executor.test.ts` lines 160-174](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/executor.test.ts#L160-L174)), and prove an irreversible plugin cleanup is deferred until commit and discarded after rollback ([`plugin-after-commit.test.ts` lines 15-23](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/plugin-after-commit.test.ts#L15-L23), [lines 79-115](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/sdk/src/plugin-after-commit.test.ts#L79-L115)).

## Does Executor truly match the proposed Recount pattern?

Partly.

It matches these principles:

- Resolve authenticated actor and active tenant before running tenant-owned behavior.
- Bind tenant and actor once at the request boundary so ordinary capability calls do not pass them repeatedly.
- Make storage enforce the partition independently of handler-level authorization.
- Keep a transaction ambient to the operations executing inside it, so nested work composes rather than starts independent transactions.
- Test both unit-level policy behavior and two-tenant end-to-end non-disclosure.

It does **not** use the exact Recount proposal. Executor's shared SDK does not yield an ambient Effect `TenantActor` service. Its host factory takes `accountId` and `organizationId` as normal arguments, constructs an executor closure around a FumaDB handle already bound with database query context, and HTTP middleware provides that completed executor to handlers. `AuthContext` is ambient in the HTTP layer, but the SDK's storage partition is captured in the executor instance, not read by command code from Effect Context. This is visible in `makeScopedExecutor`'s argument list and its `createExecutor` call ([`scoped-executor.ts` lines 238-333](https://github.com/UsefulSoftwareCo/executor/blob/1d4d161d50db1fb364318e62bf284a0654bbf331/packages/core/api/src/server/scoped-executor.ts#L238-L333)).

Executor also needs owner classes, subject-private credentials, safe tenant-wide admin reads, and Cloudflare request-owned sockets. Recount currently has one tenant concept (`Workspace`) and role-based authorization. Copying `owner`, `subject`, `reach`, platform executor, query-policy framework, or per-request database connections would add mechanism without a demonstrated Recount need.

## Recount comparison and minimal recommendation

Recount already defines the right small portable service: `WorkspaceActor = { workspaceId, workspaceMemberId, role }` ([`packages/kernel/src/actors.ts` lines 1-15](../../packages/kernel/src/actors.ts#L1-L15)). The in-progress Time Tracking Facade already consumes it directly ([`time-tracking-commands.ts` lines 132-210](../../packages/modules/time-tracking/src/time-tracking-commands.ts#L132-L210)).

The current Project repository is the old/parallel shape: it yields `WorkspaceContext` directly and closes over its Workspace ID while building the repository Layer ([`project-repository.ts` lines 15-107](../../packages/runtime-server/src/project/project-repository.ts#L15-L107)). The Project operation separately reads `WorkspaceContext` for authorization and wraps the command in `Database.withTransaction` ([`operations/project.ts` lines 11-54](../../packages/runtime-server/src/operations/project.ts#L11-L54)). This makes server persistence depend on the protocol package and makes its construction timing critical.

The minimal pattern is:

1. Keep `SessionContext` and `WorkspaceContext` as server/protocol request snapshots. After Workspace resolution, derive `WorkspaceActor` once from the trusted `WorkspaceContext`; do not accept it from a command or RPC payload.
2. Build a small request execution Layer after that derivation. It provides `WorkspaceActor`, then constructs the Workspace-scoped repository adapters and the command Facades that require them. The repository Layer may close over the actor's `workspaceId`; repositories should not import `@recount/protocol`, check roles, or receive untrusted Workspace IDs.
3. Let each operation read `WorkspaceActor` for its role check and retain the existing `Database.withTransaction(command(...))` boundary. Module Facades may read `WorkspaceActor` only for shared domain decisions or actor-owned fields (for example, Time Tracking's member ID). Commands remain intent-only.
4. Keep Recount's `Database` and `PgPool` application-scoped. Its `PgPool` is a normal Node pool and `Database.withTransaction` delegates to Drizzle ([`packages/db/src/client.ts` lines 9-39](../../packages/db/src/client.ts#L9-L39), [lines 90-129](../../packages/db/src/client.ts#L90-L129)). Executor's fresh-MemoMap and socket-per-request workaround is specifically a Cloudflare Workers lifetime rule, not a prerequisite for actor scoping.
5. Do not introduce a generic transaction port or nested transaction protocol. The existing runtime-owned transaction direction is appropriate and documented in [`shared-core-architecture.md` lines 432-441](../shared-core-architecture.md#L432-L441). Validate Drizzle's nested behavior only when a real cross-capability operation needs it.

This changes the _ambient source of trusted scope_ below the operation seam, not the security model: authorization remains a server operation concern, and every SQL query must retain its `workspace_id` predicate. A scoped repository closure reduces omission risk but is not database row-level security.

## Required proof before adopting it

- Module/Facade contract tests: provide two different `WorkspaceActor` values to the same in-memory repository behavior; prove actor-owned creation and policy decisions use only the provided actor, with commands containing no actor or Workspace fields.
- Runtime repository integration tests: seed two Workspaces with colliding entity IDs where possible; under actor A, prove list/read/update/delete cannot observe or mutate B, and prove inserts write A's `workspace_id` regardless of any entity input.
- Request composition test: issue overlapping requests with distinct resolved Workspace contexts and assert each receives the intended actor-bound repository. This guards the central failure mode of accidentally building a scope-capturing Layer at application boot. Recount need not reproduce Executor's socket test unless it deploys request-owned I/O.
- Transaction test: an operation that performs two scoped writes and fails the second leaves neither durable, while an authorization failure opens no transaction. The existing Project operation test already asserts the latter ([`projects.test.ts` lines 272-300](../../packages/runtime-server/tests/operations/projects.test.ts#L272-L300)).

## Risks and constraints

- A Layer that yields `WorkspaceActor` while application composition is built once will either fail for a missing actor or, worse, capture one request's actor for later requests. Build actor-dependent Layers inside the request effect; keep static infrastructure Layers outside it.
- `WorkspaceActor.role` is a request-start authorization snapshot, not an ownership predicate. Do not make repositories return authorization errors or use role in SQL filtering. If a decision must observe mutable authorization data atomically, make it a named in-transaction policy read.
- Future client provisioning of `WorkspaceActor` is for shared behavior/prediction only. It never grants server authority; the server must always resolve and supply its own actor after authentication and Workspace membership verification.
- Recount's architecture documents currently say shared commands and persistence ports do not read execution context and pass explicit Workspace scope instead ([`shared-core-architecture.md` lines 420-430](../shared-core-architecture.md#L420-L430)). Adopting this recommendation requires an ADR/document update to deliberately supersede that statement before the pattern is generalized.
