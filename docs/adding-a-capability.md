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
| --- | --- |
| `<domain>.ts` | Explicit domain entity schemas built with `Schema.Struct`, or `Schema.TaggedStruct` only when the entity participates in a tagged union. Define sparse `<Domain>Patch` schemas explicitly and reuse entity fields such as `<Domain>.fields.name`. Complete-entity invariants use schema `check` filters. Pure transitions merge patches before constructing the checked entity. |
| `<domain>-errors.ts` | Named error classes extending `Schema.TaggedError`, tag format `"domain/DomainErrorName"` |
| `<domain>-repository.service.ts` | The **command-side** repository port (ADR-0004): `Context.Service` with an explicit shape interface. Writes plus transactional `findById` decision reads only — no caller-facing reads, those live in runtime layers. Named domain errors + `RepositoryError.Unexpected` only; no authorization errors. Runtime adapters bind the verified tenant partition when they construct the repository. A shared decision is consumed by the `<Domain>Commands` Facade; a server-only write with no decision stays in its runtime operation. |
| `<domain>-commands.ts` | Direct command schemas (`Create<Domain>Command`, `Update<Domain>Command`; there is no one-property operation wrapper or module-level `Input`) and the `<Domain>Commands` facade. Derive related command fields from the entity schema, such as `name: Project.fields.name`, and attach generated IDs and other constructor defaults here. The `Context.Service` exposes one `layer`: it yields the repository port and implements semantic methods as small transaction scripts. Callers provide the repository adapter through the Layer, then yield the command Facade. |
| `index.ts` | Public surface only: entity, commands, operation values (`Command` schemas), errors, repository port |

Rules that reviews will check:

- Modules export only materialized `Command` schemas; callers receive decoded protocol payloads and materialize via `Command.makeEffect`. See ADR-0003.
- Unknown payloads and persisted rows decode through schemas. A complete entity invariant belongs in the entity's checked schema; add one entity smart constructor returning a tagged domain error only when a valid materialized command can violate that invariant and callers need to recover from it. Rules requiring current facts, scope, or another capability belong in command workflows. Do not introduce a shared validation abstraction.
- Commands accept caller-intent Commands only. A shared decision may read the runtime-provided `WorkspaceActor` for actor-owned facts; commands never carry trusted authority or tenant scope.
- No decide, no facade (ADR-0004): a facade method whose body only forwards to the repository gets deleted — callers use the appropriate seam directly.
- Tests in `tests/<domain>.test.ts` cover command decisions against an in-memory repository adapter.

## 4. Protocol contract

`packages/protocol/src/rpc/v1/`

- Add `<domain>.ts`: one `RpcGroup` named `<Domain>Rpcs`, procedures `"v1/<domain>/<verb>"`.
- Payloads/success use strict schemas annotated with `identifier: "RpcV1<Domain>"`. While no client runtime exists, V1 create-style payloads may omit entity IDs and handlers materialize them on the server. Require IDs only when a future client runtime passes ADR-0005's re-entry conditions; Workspace remains server-generated — see ADR-0003 and ADR-0005.
- Errors come from `errors.ts`: add wire variants of your domain errors there (tag `"rpc/v1/<DomainErrorName>"`). Wire errors expose only recovery-relevant data — no IDs already present in the request.
- Attach `WorkspaceRpcMiddleware` and `SessionRpcMiddleware` for Workspace-selected capabilities. Wrap each Workspace mutation handler with the backend `withWorkspaceExecution` adapter so it runs in the actor-scoped request graph.
- Merge the group into `AppRpcs` in `rpc/v1/index.ts`.

## 5. Runtime-server adapters

`packages/runtime-server/src/<domain>/`

- `<domain>-repository.ts`: implement the module's **command-side** repository port with Drizzle + `SqlSchema`. Close over the verified Workspace partition in the request Layer and always retain its `workspace_id` predicate alongside the entity id; use `.for("update")` on decision reads; map SQL conflicts/misses to the named domain errors via `mapFindOneError` / `mapUnexpectedError` from `../sql-errors.ts`. Export a `Layer` (e.g. `ProjectRepositoryLayer`).
- `<domain>-queries.ts`: the required home for **all** caller-facing reads (membership resolution, listing, browse, search, report) — shaped for API needs and implemented with Drizzle + `SqlSchema` here, not in the module (ADR-0004). Inline `SqlSchema` reads must not appear in `operations/<domain>.ts`.

`packages/runtime-server/src/operations/<domain>.ts`

- One `<Domain>Operations` service immediately below protocol adapters. Operations are protocol-agnostic: methods take an already-materialized Command — payload→Command mapping does not happen here (ADR-0003). Per method:
  1.  Yield `WorkspaceActor` only when the command needs trusted actor facts
  2.  Run the command inside `Database.withTransaction`; its repository is already Workspace-bound
  3.  Keep command-specific policy decisions in the capability module
- Export constructors/service interfaces; do not compose Layers here — composition happens in the backend.

Export both from the package root/index.

## 6. Backend wiring

`apps/backend/src/rpc/<domain>.ts`

- Handlers call exactly one operations method each (`Effect.fn("Rpc.<Domain>.<verb>")`) and own the version's payload→Command mapping: materialize the decoded protocol payload with `<Domain>Command.makeEffect(payload)` before calling operations (ADR-0003).
- Map failures at this seam only: `SchemaError` → `BadRequestError`, capability policy denial errors → `ForbiddenError`, `db/DatabaseError` and `repository/Unexpected` → `InternalServerError`, domain errors → their wire variants. Wire errors are hand-written in `errors.ts`; the exhaustive `catchTags` mapping is the drift guard (ADR-0003).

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

Manual smoke: start `vp run dev`, exercise create/update through the UI, confirm the authoritative response is reflected, and confirm a second workspace cannot see the data.

## Checklist

- [ ] Kernel IDs/primitives added and exported
- [ ] Table + migration generated and applied
- [ ] Module: entity, errors, repository port, commands facade, tests
- [ ] Command policy added to the capability module when needed
- [ ] Protocol: RpcGroup, wire errors, merged into `AppRpcs`
- [ ] Runtime-server: Drizzle repository adapter, operations family
- [ ] Backend: handlers with error mapping, composition wired
- [ ] Interface: client calls + route, route tree regenerated
- [ ] `vp run ready` green
