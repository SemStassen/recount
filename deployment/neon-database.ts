import * as Alchemy from "alchemy";
import * as Neon from "alchemy/Neon";
import { Effect } from "effect";

import { deployment } from "./stage.ts";

export const NeonDatabase = Effect.gen(function* () {
  const target = yield* deployment;

  const project = yield* target.stage === "production"
    ? Neon.Project("database", {
        name: "recount-production",
        region: "aws-eu-central-1",
        pgVersion: 18,
        historyRetentionSeconds: 21_600,
      }).pipe(Alchemy.RemovalPolicy.retain())
    : Neon.Project.ref("database", { stage: "production" });

  const branchDeclaration = Neon.Branch("database-application-branch", {
    project,
    // Keep main empty: application migrations and data belong to stage branches.
    parentBranch: { name: "main" },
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
