# Database infrastructure

`@recount/db` owns the database client, tables, migrations, and database testing support. Domain entities and command ports belong in [modules](../modules/README.md); their repository implementations and UI-facing queries belong in [runtime-server](../runtime-server/README.md).

Start with [client.ts](src/client.ts), [schema](src/schema/index.ts), and [PGlite testing support](testing/pglite.ts). Before changing tables or constraints, read [schema instructions](src/schema/AGENTS.md) for naming and Workspace isolation. Relationships between Workspace-owned tables preserve the Workspace partition in their foreign keys.

The [manifest](package.json) owns migration commands and their environment-file setup. Generate migrations through `vp run @recount/db#db:generate`; inspect the generated result. Apply migrations deliberately to the intended database. Generated snapshots and migration metadata remain generator-owned.

[Runtime integration tests](../runtime-server/tests) verify repositories and workflows with database adapters. This package has no separate test command. Run the relevant runtime tests and `vp check`; full verification is `vp run ready`.

The PGlite helper creates a fresh scoped database and applies migrations for each provided test layer. Runtime-server runs test files serially to reduce simultaneous engine setup without changing isolation or timeouts. Keep actual database coverage; measure startup/migration cost before adding shared databases, reset machinery, or snapshots. An outer rollback transaction is not automatically equivalent when commands own transactions.
