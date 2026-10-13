import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Neon from "alchemy/Neon";
import { Effect } from "effect";

import { deployment } from "./environment.ts";
import { localDatabaseOrigin } from "./local-database.ts";

export const Database = Effect.gen(function* () {
  const { alchemyStage } = yield* deployment;

  const project = yield* Neon.Project("database", {
    name: `recount-${alchemyStage}`,
    region: "aws-eu-central-1",
  }).pipe(Alchemy.RemovalPolicy.retain());

  const branch = yield* Neon.Branch("database-application-branch", {
    project,
    migrations: {
      dir: "./packages/db/migrations",
      table: "__drizzle_migrations__",
    },
  }).pipe(Alchemy.RemovalPolicy.retain());

  return { project, branch };
});

export const Hyperdrive = Cloudflare.Hyperdrive.Connection(
  "hyperdrive",
  Effect.gen(function* () {
    const target = yield* deployment;

    if (target.stage === "local") {
      const origin = yield* localDatabaseOrigin;

      return {
        origin,
        dev: origin,
        caching: { disabled: true },
      };
    }

    const { branch } = yield* Database;

    return {
      origin: branch.origin,
      caching: { disabled: true },
    };
  }).pipe(Effect.orDie)
);
