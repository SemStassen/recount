import * as NodeServices from "@effect/platform-node/NodeServices";
import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { Effect, Exit, Path, Schedule, Scope, Stream } from "effect";
import { ChildProcess } from "effect/process";
import { SqlClient } from "effect/sql";
import type { TestProject } from "vite-plus/test/node";

import { migrationsTable } from "../../src/migrations.ts";
import { postgresServer, postgresUrl } from "./postgres-server.ts";
import { installWriteOrderGuard } from "./write-order-guard.ts";

declare module "@effect/vitest" {
  interface ProvidedContext {
    postgresPort: number;
  }
}

const docker = Effect.fnUntraced(
  function* (args: ReadonlyArray<string>) {
    const child = yield* ChildProcess.make("docker", args, {
      stdin: "ignore",
      stderr: "inherit",
    });

    const output = yield* child.stdout.pipe(
      Stream.decodeText(),
      Stream.mkString
    );

    const exitCode = yield* child.exitCode;

    if (exitCode !== 0) {
      return yield* Effect.die(
        new Error(
          `docker ${args[0]} exited with status ${exitCode}. The *.postgres.test.ts files need a running Docker daemon. Without Docker, run \`vp test run --project pglite\`.`
        )
      );
    }

    return output.trim();
  },
  Effect.scoped,
  Effect.orDie
);

const startPostgres = Effect.acquireRelease(
  docker([
    "run",
    "--detach",
    "--rm",
    "--env",
    `POSTGRES_USER=${postgresServer.user}`,
    "--env",
    `POSTGRES_PASSWORD=${postgresServer.password}`,
    "--env",
    `POSTGRES_DB=${postgresServer.templateDatabase}`,
    "--publish",
    "127.0.0.1::5432",
    "postgres:18",
  ]),
  (containerId) => docker(["rm", "--force", containerId])
);

const migrateTemplate = Effect.gen(function* () {
  const path = yield* Path.Path;
  const sqlClient = yield* SqlClient.SqlClient;

  // The server restarts once while the image initializes, so the first connections can fail.
  yield* sqlClient`select 1`.pipe(
    Effect.retry({ schedule: Schedule.spaced("200 millis"), times: 150 })
  );

  const database = yield* PgDrizzle.make().pipe(
    Effect.provide(PgDrizzle.DefaultServices)
  );

  yield* migrate(database, {
    migrationsFolder: path.join(import.meta.dirname, "../../migrations"),
    migrationsTable,
  });

  yield* installWriteOrderGuard((statement) => database.execute(statement));
});

export async function setup(project: TestProject) {
  const scope = Scope.makeUnsafe();

  const publishedPort = await Effect.runPromise(
    Effect.gen(function* () {
      const containerId = yield* startPostgres;

      const address = yield* docker(["port", containerId, "5432/tcp"]);

      const port = Number(address.slice(address.lastIndexOf(":") + 1));

      yield* migrateTemplate.pipe(
        Effect.provide(
          PgClient.layer({
            url: postgresUrl(port, postgresServer.templateDatabase),
          })
        )
      );

      return port;
    }).pipe(
      Scope.provide(scope),
      // Vitest runs no teardown after a failed setup, so remove the container here.
      Effect.onError(() => Scope.close(scope, Exit.void)),
      Effect.provide(NodeServices.layer)
    )
  );

  project.provide("postgresPort", publishedPort);

  return async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  };
}
