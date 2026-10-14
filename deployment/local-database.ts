import * as Alchemy from "alchemy";
import type * as Cloudflare from "alchemy/Cloudflare";
import * as Command from "alchemy/Command";
import * as Docker from "alchemy/Docker";
import * as Output from "alchemy/Output";
import { Effect, Redacted, Schedule } from "effect";

export const localDatabaseOrigin: Cloudflare.Hyperdrive.DevOrigin = {
  scheme: "postgres",
  host: "127.0.0.1",
  port: 15_432,
  database: "recount",
  user: "recount",
  password: Redacted.make("password"),
  sslmode: "disable",
};

const url = new URL(
  `${localDatabaseOrigin.scheme}://${localDatabaseOrigin.host}`
);

url.port = String(localDatabaseOrigin.port);

url.username = localDatabaseOrigin.user;

url.password = Redacted.value(localDatabaseOrigin.password);

url.pathname = localDatabaseOrigin.database;

export const localDatabaseUrl = Redacted.make(url.href);

export const LocalDatabase = Effect.gen(function* () {
  const origin = localDatabaseOrigin;

  const image = yield* Docker.RemoteImage("postgres-image", {
    name: "postgres",
    tag: "18",
    alwaysPull: false,
  });

  const container = yield* Docker.Container("postgres", {
    name: "recount-postgres-1",
    image,
    environment: {
      POSTGRES_DB: origin.database,
      POSTGRES_USER: origin.user,
      POSTGRES_PASSWORD: origin.password,
    },
    ports: [
      {
        external: `${origin.host}:${origin.port}`,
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
        origin.user,
        "--dbname",
        origin.database,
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
  const start = yield* Command.Exec("postgres-start", {
    command: Output.interpolate`docker start ${container.id}`,
    memo: false,
    timeout: "1 minute",
  });

  const migrationCommand = Output.all(start.hash, container.id).pipe(
    Output.mapEffect(
      Effect.fnUntraced(function* ([, id]) {
        const docker = yield* Docker.Docker;

        const healthy = yield* docker.container.inspect(id).pipe(
          Effect.map(
            (info) =>
              info.State.Status === "running" &&
              info.State.Health?.Status === "healthy"
          ),
          Effect.repeat({
            while: (ready) => !ready,
            schedule: Schedule.recurs(59).pipe(
              Schedule.addDelay(() => Effect.succeed("1 second"))
            ),
          }),
          Effect.orDie
        );

        if (!healthy) {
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

  const migrations = yield* Command.Exec("database-migrations", {
    command: migrationCommand,
    memo: false,
    timeout: "2 minutes",
  });

  return {
    ...origin,
    port: migrations.hash.pipe(Output.map(() => origin.port)),
  };
});
