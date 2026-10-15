# Database infrastructure

`@recount/db` owns the database client, tables, migrations, and database testing support. Domain entities and command ports belong in [modules](../domain/README.md); their repository implementations and UI-facing queries belong in [runtime-server](../runtime-server/README.md).

Start with [Database](src/database.ts), [PgPool](src/pg-pool.ts), [PostgreSQL transactions](src/transaction.pg.ts), [schema](src/schema/index.ts), and [PGlite test support](tests/harness/pglite.ts). Before changing tables or constraints, read [schema instructions](src/schema/AGENTS.md) for naming and Workspace isolation. Relationships between Workspace-owned tables preserve the Workspace partition in their foreign keys.

`Database.layer({ connectionString })` provides Effect Drizzle and owns its native pool. `PgPool.layer({ connectionString })` separately provides the node-postgres pool used by Better Auth. Composition roots resolve the redacted URL once and merge both layers; neither driver reads configuration from the other's pool.

Configure TLS in supplied PostgreSQL connection URLs with `sslmode=verify-full` (using `?` for the first query parameter or `&` for an additional one). Both drivers support this mode with certificate and hostname verification. Use `sslmode=disable` only for a trusted local plaintext endpoint. Do not use node-postgres-specific TLS options such as `ssl=true` or certificate-file URL parameters: the native Effect driver ignores them. Hyperdrive supplies the Worker's connection string and manages encryption to the origin independently.

The [manifest](package.json) owns migration commands. Local tools use the fixed connection defined alongside [Docker PostgreSQL](../../deployment/local-database.ts), independently of `DATABASE_URL` in the environment. Generate migrations through `vp run @recount/db#db:generate`; inspect the generated result. Apply migrations deliberately to the intended database. Generated snapshots and migration metadata remain generator-owned.

[Runtime integration tests](../runtime-server/tests) verify repositories and workflows with database adapters. This package has no separate test command. Run the relevant runtime tests and `vp check`; full verification is `vp run ready`.

The PGlite helper restores a migrated snapshot into a fresh scoped connection per acquisition. Reusing the snapshot avoids repeated setup without sharing live connections or test writes. [Test support](../../docs/guides/testing.md#server-real-storage-and-explicit-workspace-authority) owns isolation and harness guidance; native PostgreSQL locking/pool behavior requires its own verification.

## Temporary Drizzle compatibility patch

The root manifest registers [a Bun patch](../../patches/drizzle-orm@1.0.0-rc.5-5935859.patch) for `drizzle-orm@1.0.0-rc.5-5935859`. This release's Effect PostgreSQL and PGlite declarations still import `SqlError` from `effect/unstable/sql/SqlError`; Recount's pinned Effect 4.0.2 exposes it at `effect/sql/SqlError`. The patch updates those imports in the adapters' and shared PostgreSQL Effect declarations, covering both `.d.ts` and `.d.cts`. It changes no runtime JavaScript or database behaviour.

No upstream issue is recorded for this workaround. Keep it version-specific rather than carrying it forward automatically. On a Drizzle upgrade, inspect the unpatched release's declarations: once the affected imports use the supported Effect SQL path, remove the patch file and its root `patchedDependencies` entry, regenerate `bun.lock` with `bun install`, and run `vp check` plus the existing runtime-server and backend tests. A patch that no longer applies is a prompt to inspect upstream, not to recreate it blindly. These checks validate compatibility with the installed Effect version; PGlite tests do not establish native PostgreSQL or Hyperdrive compatibility.
