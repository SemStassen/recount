import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Docker from "alchemy/Docker";
import * as Planetscale from "alchemy/Planetscale";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { BackendWorker } from "./apps/backend/deployment.ts";
import BackendWorkerLayer from "./apps/backend/src/worker.ts";

const DockerContainers = Effect.gen(function* () {
  const composeProject = { "com.docker.compose.project": "recount" };

  const network = yield* Docker.Network("internal", {
    labels: composeProject,
  });

  const image = yield* Docker.RemoteImage("postgres-image", {
    name: "postgres",
    tag: "18",
    alwaysPull: false,
  });
  const data = yield* Docker.Volume("postgres-data", {
    labels: composeProject,
  });

  const postgres = yield* Docker.Container("postgres", {
    image,
    environment: {
      POSTGRES_DB: "app",
      POSTGRES_USER: "recount",
      POSTGRES_PASSWORD: "password",
    },
    ports: [{ external: 15_432, internal: 5432 }],
    volumes: [
      {
        hostPath: data.name,
        containerPath: "/var/lib/postgresql",
      },
    ],
    networks: [
      {
        name: network.name,
        aliases: ["postgres"],
      },
    ],
    healthcheck: {
      startPeriod: 10,
      cmd: "pg_isready -U recount -d app",
      interval: "5 seconds",
      timeout: "5 seconds",
      retries: 10,
    },
    start: true,
    labels: {
      ...composeProject,
      "com.docker.compose.service": "postgres",
    },
  });

  return {
    database: {
      connectionString: "postgresql://recount:password@127.0.0.1:15432/app",
    },
  };
});

const Database = Effect.gen(function* () {
  const database = yield* Planetscale.PostgresDatabase("database", {
    region: { slug: "us-east" },
    clusterSize: "PS_10",
  });

  const branch = yield* Planetscale.PostgresBranch("database-branch", {
    database,
    isProduction: true,
  });

  const role = yield* Planetscale.PostgresRole("database-role", {
    database,
    branch,
    inheritedRoles: ["postgres"],
  });

  return { database, branch, role };
});

export const Hyperdrive = Effect.gen(function* () {
  if (yield* Alchemy.ALCHEMY_DEV) {
    const { database } = yield* DockerContainers;

    return yield* Cloudflare.Hyperdrive.Connection("hyperdrive", {
      dev: "postgresql://recount:password@127.0.0.1:15432/app",
    });
  }

  const { role } = yield* Database;

  return yield* Cloudflare.Hyperdrive.Connection("hyperdrive", {
    origin: role.origin,
  });
});

export default Alchemy.Stack(
  "Recount",
  {
    providers: Layer.mergeAll(
      Cloudflare.providers(),
      Planetscale.providers(),
      Docker.providers()
    ),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    yield* Hyperdrive;

    const backendWorker = yield* BackendWorker;

    return {
      backendWorker: {
        url: backendWorker.url,
      },
    };
  }).pipe(Effect.provide(BackendWorkerLayer))
);
