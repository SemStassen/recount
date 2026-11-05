import * as Docker from "@alchemy.run/docker";
import {
  localApplicationRole,
  localDatabase,
} from "@recount/db/local-database";
import * as Alchemy from "alchemy";
import * as Command from "alchemy/Command";
import * as Output from "alchemy/Output";
import { Effect, Schedule } from "effect";

export const localDatabaseOrigin = Effect.gen(function* () {
  const postgresImage = yield* Docker.RemoteImage("postgres-image", {
    name: "postgres",
    tag: "18",
    alwaysPull: false,
  });

  const postgresContainer = yield* Docker.Container("postgres", {
    name: "recount-postgres-1",
    image: postgresImage,
    environment: {
      POSTGRES_DB: localDatabase.database,
      POSTGRES_USER: localDatabase.user,
      POSTGRES_PASSWORD: localDatabase.password,
    },
    ports: [
      {
        external: `${localDatabase.host}:${localDatabase.port}`,
        internal: 5432,
      },
    ],
    // Docker creates this named volume if it does not exist. The volume stays when the container is removed.
    volumes: [
      {
        hostPath: "recount_postgres-data",
        containerPath: "/var/lib/postgresql",
      },
    ],
    restart: "unless-stopped",
    healthcheck: {
      cmd: [
        "CMD",
        "pg_isready",
        "--username",
        localDatabase.user,
        "--dbname",
        localDatabase.database,
      ],
      interval: "5 seconds",
      timeout: "5 seconds",
      retries: 5,
      startPeriod: "5 seconds",
    },
    start: true,
  }).pipe(Alchemy.AdoptPolicy.adopt(true));

  // The pinned container provider does not reconcile a manually stopped container
  // when its props do not change. Docker start is idempotent, so it runs on each dev apply.
  const startPostgres = yield* Command.Exec("postgres-start", {
    command: Output.interpolate`docker start ${postgresContainer.id}`,
    memo: false,
    timeout: "1 minute",
  });

  const applyMigrationsCommand = Output.all(
    startPostgres.hash,
    postgresContainer.id
  ).pipe(
    Output.mapEffect(
      Effect.fnUntraced(function* ([, containerId]) {
        const docker = yield* Docker.Docker;

        const isHealthy = yield* docker.container.inspect(containerId).pipe(
          Effect.map(
            (containerDetails) =>
              containerDetails.State.Status === "running" &&
              containerDetails.State.Health?.Status === "healthy"
          ),
          Effect.repeat({
            while: (isReady) => !isReady,
            schedule: Schedule.recurs(59).pipe(
              Schedule.addDelay(() => Effect.succeed("1 second"))
            ),
          }),
          Effect.orDie
        );

        if (!isHealthy) {
          return yield* Effect.die(
            new Error(
              "Local PostgreSQL did not become healthy. Inspect its Docker logs."
            )
          );
        }

        return "vp run @recount/db#db:migrate && vp run @recount/db#db:application-role";
      })
    )
  );

  const appliedMigrations = yield* Command.Exec("database-migrations", {
    command: applyMigrationsCommand,
    memo: false,
    timeout: "2 minutes",
  });

  return {
    ...localDatabase,
    ...localApplicationRole,
    port: appliedMigrations.hash.pipe(Output.map(() => localDatabase.port)),
  };
});
