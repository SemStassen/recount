# Database

The database client, tables, migrations and PGlite test support. Before you change tables or constraints, read the [schema rules](src/schema/AGENTS.md).

- `Database.layer({ connectionString })` provides Effect Drizzle with its own native pool. `PgPool.layer(...)` provides the separate node-postgres pool for Better Auth.
- Row-level security limits each statement to its `DatabaseScope` ([ADR-0014](../../docs/adr/0014-postgres-enforces-workspace-isolation.md)). `Database.scopedLayer` binds a scope for a request. `withDatabaseScope` sets one for an effect. Without a scope, a statement sees no Workspace rows.
- Local development connects as the `application` role, which `db:application-role` creates. The local tools connect as the superuser.
- TLS: use `sslmode=verify-full` in connection URLs. Use `sslmode=disable` only for trusted local plaintext. Do not use node-postgres options such as `ssl=true` or certificate-file parameters. The Effect driver ignores them.
- Generate migrations with `vp run @recount/db#db:generate` and review the SQL. Local tools use the fixed [Docker connection](src/local-database.ts), not `DATABASE_URL`. The generator owns snapshots and migration metadata.
- [PGlite support](tests/harness/pglite.ts) gives each acquisition its own in-memory copy of a database. The database migrates once for each run ([test support](../../docs/guides/testing.md)). Tests run as the `application` role. [`asDatabaseOwner`](tests/harness/database-owner.ts) lets a test inspect the rows of every Workspace.

## Drizzle patch

[This Bun patch](../../patches/drizzle-orm@1.0.0-rc.5-5935859.patch) rewrites `SqlError` type imports in `drizzle-orm@1.0.0-rc.5-5935859` from `effect/unstable/sql/SqlError` to the Effect 4 path `effect/sql/SqlError`. It changes no runtime code. On a Drizzle upgrade, check the new declarations. When they use the supported path, do these steps:

1. Delete the patch and its `patchedDependencies` entry.
2. Run `bun install`.

If the patch no longer applies, examine upstream. Do not make the patch again.
