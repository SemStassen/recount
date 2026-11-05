import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import { Effect, Redacted } from "effect";
import { Pool } from "pg";

import {
  localApplicationRole,
  localDatabaseUrl,
} from "../src/local-database.ts";

// Idempotent, because local development runs it on every start.
const createApplicationRole = Effect.fn("createApplicationRole")(function* () {
  const pool = yield* Effect.acquireRelease(
    Effect.sync(
      () => new Pool({ connectionString: Redacted.value(localDatabaseUrl) })
    ),
    (acquiredPool) =>
      Effect.promise(async () => {
        await acquiredPool.end();
      })
  );

  const { user, password } = localApplicationRole;

  yield* Effect.tryPromise(async () => {
    await pool.query(`
      do $$
      begin
        if not exists (select from pg_roles where rolname = '${user}') then
          create role ${user} login password '${Redacted.value(password)}' nobypassrls;
        end if;
      end
      $$
    `);
  });

  yield* Effect.tryPromise(async () => {
    await pool.query(`grant pg_read_all_data, pg_write_all_data to ${user}`);
  });
});

BunRuntime.runMain(Effect.scoped(createApplicationRole()));
