import * as Alchemy from "alchemy";
import type * as Cloudflare from "alchemy/Cloudflare";
import * as Command from "alchemy/Command";
import * as Docker from "alchemy/Docker";
import * as Output from "alchemy/Output";
import { Effect, Redacted, Schedule } from "effect";

const postgresOrigin = {
  scheme: "postgres",
  host: "127.0.0.1",
  port: 15_432,
  database: "recount",
  user: "recount",
  password: Redacted.make("password"),
  sslmode: "disable",
} satisfies Cloudflare.Hyperdrive.DevOrigin;

export const localApplicationHyperdriveUrl = Redacted.make(
  `${postgresOrigin.scheme}://${postgresOrigin.user}:${Redacted.value(postgresOrigin.password)}@${postgresOrigin.host}:${postgresOrigin.port}/${postgresOrigin.database}?sslmode=${postgresOrigin.sslmode}`
);

export const LocalDatabase = Effect.gen(function* () {
  const postgresImage = yield* Docker.RemoteImage("postgres-image", {
    name: "postgres",
    tag: "18",
    alwaysPull: false,
  });

  const postgresContainer = yield* Docker.Container("postgres", {
    name: "recount-postgres-1",
    image: postgresImage,
    environment: {
      POSTGRES_DB: postgresOrigin.database,
      POSTGRES_USER: postgresOrigin.user,
      POSTGRES_PASSWORD: postgresOrigin.password,
    },
    ports: [
      {
        external: `${postgresOrigin.host}:${postgresOrigin.port}`,
        internal: 5432,
      },
    ],
    // Docker creates this named volume if absent and preserves it across container removal.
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
        postgresOrigin.user,
        "--dbname",
        postgresOrigin.database,
      ],
      interval: "5 seconds",
      timeout: "5 seconds",
      retries: 5,
      startPeriod: "5 seconds",
    },
    start: true,
  }).pipe(Alchemy.AdoptPolicy.adopt(true));

  // The pinned container provider does not reconcile a manually stopped container
  // when its props are unchanged. Docker start is idempotent and runs each dev apply.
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
        const dockerClient = yield* Docker.Docker;

        const isHealthy = yield* dockerClient.container
          .inspect(containerId)
          .pipe(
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

        return "vp run @recount/db#db:migrate";
      })
    )
  );

  const appliedMigrations = yield* Command.Exec("database-migrations", {
    command: applyMigrationsCommand,
    memo: false,
    timeout: "2 minutes",
  });

  return {
    ...postgresOrigin,
    port: appliedMigrations.hash.pipe(Output.map(() => postgresOrigin.port)),
  };
});
