import * as NodeServices from "@effect/platform-node/NodeServices";
import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import {
  Effect,
  Exit,
  Path,
  Result,
  Schedule,
  Schema,
  Scope,
  Stream,
} from "effect";
import { ChildProcess } from "effect/process";
import { SqlClient } from "effect/sql";
import type { TestProject } from "vite-plus/test/node";

import { migrationsTable } from "../../src/migrations.ts";
import { postgresServer, postgresUrl } from "./postgres-server.ts";
import { installWriteOrderGuard } from "./write-order-guard.ts";

export const PostgresServerStatus = Schema.Union([
  Schema.Struct({ status: Schema.Literal("running"), port: Schema.Int }),
  Schema.Struct({
    status: Schema.Literal("unavailable"),
    reason: Schema.String,
  }),
]).pipe(Schema.toTaggedUnion("status"));

type PostgresServerStatus = typeof PostgresServerStatus.Type;

declare module "@effect/vitest" {
  interface ProvidedContext {
    postgres: PostgresServerStatus;
  }
}

class DockerCommandError extends Schema.TaggedError<DockerCommandError>()(
  "DockerCommandError",
  { command: Schema.String, exitCode: Schema.Int }
) {
  override get message() {
    return `docker ${this.command} exited with status ${this.exitCode}.`;
  }
}

const docker = Effect.fnUntraced(function* (args: ReadonlyArray<string>) {
  const child = yield* ChildProcess.make("docker", args, {
    stdin: "ignore",
    stderr: "inherit",
  });

  const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString);

  const exitCode = yield* child.exitCode;

  if (exitCode !== 0) {
    return yield* new DockerCommandError({ command: args.join(" "), exitCode });
  }

  return output.trim();
}, Effect.scoped);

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
  (containerId) => docker(["rm", "--force", containerId]).pipe(Effect.orDie)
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

// Only tests that provide the native PostgreSQL layer need Docker, so a missing daemon fails those
// tests instead of the whole run.
export async function setup(project: TestProject) {
  const scope = Scope.makeUnsafe();

  const postgres = await Effect.runPromise(
    Effect.gen(function* () {
      const started = yield* Effect.result(startPostgres);

      if (Result.isFailure(started)) {
        return PostgresServerStatus.cases.unavailable.make({
          status: "unavailable",
          reason: `Native PostgreSQL tests could not start their Docker container. ${started.failure.message}`,
        });
      }

      const address = yield* docker(["port", started.success, "5432/tcp"]).pipe(
        Effect.orDie
      );

      const port = Number(address.slice(address.lastIndexOf(":") + 1));

      yield* migrateTemplate.pipe(
        Effect.provide(
          PgClient.layer({
            url: postgresUrl(port, postgresServer.templateDatabase),
          })
        )
      );

      return PostgresServerStatus.cases.running.make({
        status: "running",
        port,
      });
    }).pipe(
      Scope.provide(scope),
      // Vitest runs no teardown after a failed setup, so remove the container here.
      Effect.onError(() => Scope.close(scope, Exit.void)),
      Effect.provide(NodeServices.layer)
    )
  );

  project.provide("postgres", postgres);

  return async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  };
}
