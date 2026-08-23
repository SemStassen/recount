# Adding a Capability

A runbook for adding a new domain capability end-to-end. Follow top to bottom; each step depends on the ones above it.

Reference implementation: **Project** (`@recount/project`). When in doubt, copy its shape.

The regular fan-out for one capability:

```text
packages/kernel/src/ids.ts                      (new branded IDs)
packages/db/src/schema/<domain>.ts              (table + export)
packages/modules/<domain>/src/*                 (entity, errors, ports, commands)
packages/protocol/src/rpc/v1/<domain>.ts        (transport contract)
packages/runtime-server/src/<domain>/*          (Drizzle adapter)
packages/runtime-server/src/operations/<domain>.ts  (authorization + transactions)
apps/backend/src/rpc/<domain>.ts                (handlers + error mapping)
apps/backend/src/composition.ts                 (wiring)
```

## 0. Before you start

- Capability name is decided and follows the vocabulary rules in `docs/shared-core-architecture.md` (one name across module, operations, and protocol namespaces).
- Check whether an ID or primitive you need already exists in `@recount/kernel`. Never redefine one locally.
- If the capability depends on another module's errors/entities/commands, that's allowed — keep the graph acyclic (see Architecture Notes in root `AGENTS.md`).

## 1. Kernel primitives

`packages/kernel/src/ids.ts`

- Add a branded ID if the entity has its own identity: follow the existing `ProjectId` pattern.
- Export from `src/index.ts`.
- Add shared primitives (slugs, roles, scopes) to `primitives.ts`, not to the module.

## 2. Database table

`packages/db/src/schema/<domain>.ts`

- One file per domain, following `schema/project.ts`: reuse `primaryIdColumn()` and `metadataColumns()` from `../snippets.ts`.
- Reference parent tables explicitly (`workspaceId` → `workspacesTable.id`, `onDelete: "cascade"`).
- Add the composite unique index `(id, workspaceId)` — tenant scoping relies on it.
- Export the table from `schema/index.ts`.
- Generate and run the migration:

```sh
vp run @recount/db#db:generate
vp run @recount/db#db:migrate
```

## 3. Domain module

`packages/modules/<domain>/` — pure Effect, depends only on `@recount/kernel` (+ other modules' exported contracts). No Drizzle, no transport types.

Files, in dependency order:

| File | Contents |
|---|---|
| `<domain>.ts` | Entity schemas: `<Domain>` (plain `S.Struct`), plus `<Domain>Create` and `<Domain>Update` derived with `EntitySchema.create` / `EntitySchema.patch` from `@recount/kernel` (generated fields optional-with-default, identity/scope omitted), pure decision helpers, and the scope type (`<Domain>Scope`) |
| `<domain>-errors.ts` | Named error classes extending `Schema.TaggedError`, tag format `"domain/DomainErrorName"` |
| `<domain>-repository.service.ts` | The **command-side** repository port (ADR-0004): `Context.Service` with an explicit shape interface. Writes plus transactional `findById` decision reads only — no caller-facing reads, those live in runtime layers. Named domain errors + `RepositoryError.Unexpected` only; no authorization errors; every method takes explicit `scope`. Consumed solely by the `<Domain>Commands` facade |
| `<domain>-commands.ts` | Operation values (`Create<Domain>`, `Update<Domain>`, each owning exactly one `Command` schema — there is no module-level `Input`) and the `<Domain>Commands` facade: `Context.Service` whose canonical `make` yields the repository port and implements semantic methods as small transaction scripts. Expose `<Domain>Commands.layer` over the same construction |
| `index.ts` | Public surface only: entity, commands, operation values (`Command` schemas), errors, repository port |

Rules that reviews will check:

- Modules export only materialized `Command` schemas; callers receive decoded protocol payloads and materialize via `Command.makeEffect`. See ADR-0003.
- Commands accept `{ scope, command }`; they never read execution context (`WorkspaceContext`, auth) — that belongs to operations.
- No decide, no facade (ADR-0004): a facade method whose body only forwards to the repository gets deleted — callers use the appropriate seam directly.
- Tests in `tests/<domain>.test.ts` cover command decisions against an in-memory repository adapter.

## 4. Protocol contract

`packages/protocol/src/rpc/v1/`

- Add `<domain>.ts`: one `RpcGroup` named `<Domain>Rpcs`, procedures `"v1/<domain>/<verb>"`.
- Payloads/success use strict schemas annotated with `identifier: "RpcV1<Domain>"`. Create-style payloads require entity IDs (Workspace is the exception: server-generated); a future public API surface will omit them — see ADR-0003.
- Errors come from `errors.ts`: add wire variants of your domain errors there (tag `"rpc/v1/<DomainErrorName>"`). Wire errors expose only recovery-relevant data — no IDs already present in the request.
- Attach `WorkspaceRpcMiddleware` and `SessionRpcMiddleware`.
- Merge the group into `AppRpcs` in `rpc/v1/index.ts`.

## 5. Runtime-server adapters

`packages/runtime-server/src/<domain>/`

- `<domain>-repository.ts`: implement the module's **command-side** repository port with Drizzle + `SqlSchema`. Always filter by `scope.workspaceId` alongside the entity id; use `.for("update")` on decision reads; map SQL conflicts/misses to the named domain errors via `mapFindOneError` / `mapUnexpectedError` from `../sql-errors.ts`. Export a `Layer` (e.g. `ProjectRepositoryLayer`).
- `<domain>-queries.ts`: the required home for **all** caller-facing reads (membership resolution, listing, browse, search, report) — shaped for API needs and implemented with Drizzle + `SqlSchema` here, not in the module (ADR-0004). Inline `SqlSchema` reads must not appear in `operations/<domain>.ts`.

`packages/runtime-server/src/operations/<domain>.ts`

- One `<Domain>Operations` service immediately below protocol adapters. Operations are protocol-agnostic: methods take `{ scope, command }` with an already-materialized Command — payload→Command mapping does not happen here (ADR-0003). Per method:
  1. Yield `WorkspaceContext`
  2. Check permission via `Authorization.require({ permission, role })` (add permissions to `packages/modules/authorization` first)
  3. Derive explicit workspace scope and run the command inside `Database.withTransaction`
- Export constructors/service interfaces; do not compose Layers here — composition happens in the backend.

Export both from the package root/index.

## 6. Backend wiring

`apps/backend/src/rpc/<domain>.ts`

- Handlers call exactly one operations method each (`Effect.fn("Rpc.<Domain>.<verb>")`) and own the version's payload→Command mapping: materialize the decoded protocol payload with `<Op>.Command.makeEffect(payload)` before calling operations (ADR-0003).
- Map failures at this seam only: `SchemaError` → `BadRequestError`, `authorization/AuthorizationDeniedError` → `ForbiddenError`, `db/DatabaseError` and `repository/Unexpected` → `InternalServerError`, domain errors → their wire variants. Wire errors are hand-written in `errors.ts`; the exhaustive `catchTags` mapping is the drift guard (ADR-0003).

`apps/backend/src/composition.ts`

- Add to the stack bottom-up: repository layer → module commands layer → operations layer (provided with `Authorization`) → RPC handlers layer in the HTTP router merge.

## 7. Interface

- Call procedures through `src/lib/services/rpc-client.ts`; do not hand-roll fetches.
- Add routes under `src/routes/_app/$workspaceSlug/...`, then regenerate: `vp run @recount/interface#generate-routes`.

## 8. Verify

```sh
vp check
vp run -r test
vp run -r build
```

Manual smoke: start `vp run dev`, exercise create/update through the UI, confirm optimistic state and authoritative reconciliation behave, and confirm a second workspace cannot see the data.

## Checklist

- [ ] Kernel IDs/primitives added and exported
- [ ] Table + migration generated and applied
- [ ] Module: entity, errors, repository port, commands facade, tests
- [ ] Permissions added to `@recount/authorization`
- [ ] Protocol: RpcGroup, wire errors, merged into `AppRpcs`
- [ ] Runtime-server: Drizzle repository adapter, operations family
- [ ] Backend: handlers with error mapping, composition wired
- [ ] Interface: client calls + route, route tree regenerated
- [ ] `vp run ready` green
