import * as Alchemy from "alchemy";
import * as Neon from "alchemy/Neon";
import { Effect } from "effect";

export const ProductionDatabase = Effect.gen(function* () {
  const databaseProject = yield* Neon.Project("database", {
    name: "recount-production",
    region: "aws-eu-central-1",
    pgVersion: 18,
    historyRetentionSeconds: 21_600,
  }).pipe(Alchemy.RemovalPolicy.retain());

  const applicationBranch = yield* Neon.Branch("database-application-branch", {
    project: databaseProject,
    parentBranch: { name: "main" },
    migrations: {
      dir: "./packages/db/migrations",
      table: "__drizzle_migrations__",
    },
  }).pipe(Alchemy.RemovalPolicy.retain());

  return applicationBranch;
});
