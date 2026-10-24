import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Console, Effect, Redacted, Stdio } from "effect";
import { Command, Prompt } from "effect/cli";
import { Pool } from "pg";

import { localApplicationHyperdriveUrl } from "../../../deployment/local-database.ts";

const resetDatabase = Effect.fn("resetDatabase")(function* () {
  const stdio = yield* Stdio.Stdio;
  const stdinIsTerminal = yield* stdio.stdinIsTerminal;
  const stdoutIsTerminal = yield* stdio.stdoutIsTerminal;

  if (!stdinIsTerminal || !stdoutIsTerminal) {
    return yield* Effect.die(
      new Error(
        "Database reset requires an interactive terminal for confirmation."
      )
    );
  }

  const connectionString = Redacted.value(localApplicationHyperdriveUrl);

  const pool = yield* Effect.acquireRelease(
    Effect.sync(() => new Pool({ connectionString })),
    (acquiredPool) =>
      Effect.promise(async () => {
        await acquiredPool.end();
      })
  );

  const { rows } = yield* Effect.tryPromise(async () => {
    const result = await pool.query<{
      database: string;
      role: string;
      host: string | null;
      port: number | null;
    }>(`
      SELECT
        current_database() AS database,
        current_user AS role,
        inet_server_addr()::text AS host,
        inet_server_port() AS port
    `);

    return result;
  });

  const [connectedDatabase] = rows;

  if (connectedDatabase === undefined) {
    return yield* Effect.die(
      new Error("Could not identify the connected database.")
    );
  }

  const location = connectedDatabase.host ?? "local socket";

  const port =
    connectedDatabase.port === null ? "" : `:${connectedDatabase.port}`;

  yield* Console.error(
    "WARNING: This permanently deletes every object in the public schema."
  );
  yield* Console.error(
    `Target database: ${connectedDatabase.database} at ${location}${port} as ${connectedDatabase.role}`
  );
  yield* Console.error(
    "This includes tables, enums, views, sequences, and migrations."
  );

  const confirmation = yield* Prompt.String({
    message: `Type 'y' or 'yes' then press Enter to reset '${connectedDatabase.database}'`,
  });

  const isConfirmed = confirmation === "y" || confirmation === "yes";

  if (!isConfirmed) {
    return yield* Console.log("Database reset cancelled.");
  }

  yield* Effect.tryPromise(async () => {
    await pool.query("DROP SCHEMA public CASCADE");
  });
  yield* Effect.tryPromise(async () => {
    await pool.query("CREATE SCHEMA public");
  });

  return yield* Console.log(
    `Reset public schema in database '${connectedDatabase.database}'.`
  );
});

const command = Command.make("db:reset", {}, () =>
  Effect.scoped(resetDatabase())
).pipe(
  Command.withDescription(
    "Remove all tables, enums, and other objects from the public schema."
  )
);

const program = command.pipe(
  Command.run({ version: "0.0.0" }),
  Effect.provide(BunServices.layer)
);

BunRuntime.runMain(program);
