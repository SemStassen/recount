# Database

The database client, tables, migrations and PGlite test support. Before changing tables or constraints, read [schema rules](src/schema/AGENTS.md).

- `Database.layer({ connectionString })` provides Effect Drizzle with its own native pool; `PgPool.layer(...)` provides the separate node-postgres pool Better Auth uses.
- TLS: use `sslmode=verify-full` in connection URLs (`sslmode=disable` only for trusted local plaintext). Do not use node-postgres options like `ssl=true` or certificate-file parameters; the Effect driver ignores them.
- Generate migrations with `vp run @recount/db#db:generate` and review the SQL. Local tools use the fixed [Docker connection](../deployment/src/local-database.ts), not `DATABASE_URL`. Snapshots and migration metadata are generator-owned.
- [PGlite support](tests/harness/pglite.ts) gives each acquisition its own in-memory copy of a database migrated once per run ([test support](../../docs/guides/testing.md)).

## Drizzle patch

[This Bun patch](../../patches/drizzle-orm@1.0.0-rc.5-5935859.patch) rewrites `SqlError` type imports in `drizzle-orm@1.0.0-rc.5-5935859` from `effect/unstable/sql/SqlError` to Effect 4's `effect/sql/SqlError`; it changes no runtime code. On a Drizzle upgrade, check the new declarations: once they use the supported path, delete the patch and its `patchedDependencies` entry and run `bun install`. A patch that no longer applies means inspect upstream, not recreate it.
