import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Neon from "alchemy/Neon";
import { Config, Effect } from "effect";

import { deployment } from "./environment.ts";
import { localDatabaseOrigin } from "./local-database.ts";
import { projectSettings } from "./project-settings.ts";

export const Database = Effect.gen(function* () {
  const target = yield* deployment;
  const { alchemyStage } = target;

  const orgId = yield* Config.String("NEON_ORG_ID").pipe(
    Config.withDefault(projectSettings.neonOrgId)
  );

  const projectProps: Neon.Project["Props"] = {
    name: `recount-${alchemyStage}`,
    region: "aws-eu-central-1",
    pgVersion: 18,
    historyRetentionSeconds: 21_600,
  };

  if (orgId !== "") {
    projectProps.orgId = orgId;
  }

  const projectDeclaration = Neon.Project("database", projectProps);

  const project = yield* target.stage === "production"
    ? projectDeclaration.pipe(Alchemy.RemovalPolicy.retain())
    : projectDeclaration;

  const branchDeclaration = Neon.Branch("database-application-branch", {
    project,
    migrations: {
      dir: "./packages/db/migrations",
      table: "__drizzle_migrations__",
    },
  });

  const branch = yield* target.stage === "production"
    ? branchDeclaration.pipe(Alchemy.RemovalPolicy.retain())
    : branchDeclaration;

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
