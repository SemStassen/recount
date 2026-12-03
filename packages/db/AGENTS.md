# Database

The database client, tables, migrations and PGlite test support. Before you change tables or constraints, read the [schema rules](src/schema/AGENTS.md).

- `Database.layer({ connectionString })` provides Effect Drizzle with its own native pool. `PgPool.layer(...)` provides the separate node-postgres pool for Better Auth.
- TLS: use `sslmode=verify-full` in connection URLs. Use `sslmode=disable` only for trusted local plaintext. Do not use node-postgres options such as `ssl=true` or certificate-file parameters. The Effect driver ignores them.
- Generate migrations with `vp run @recount/db#db:generate` and review the SQL. Local tools use the fixed [Docker connection](src/local-database.ts), not `DATABASE_URL`. The generator owns snapshots and migration metadata.
- [PGlite support](tests/harness/pglite.ts) gives each acquisition its own in-memory copy of a database. The database migrates once for each run ([test support](../../docs/guides/testing.md)).
