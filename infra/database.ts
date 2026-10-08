import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Neon from "alchemy/Neon";
import * as Effect from "effect/Effect";

export const Database = Effect.gen(function* () {
  const isDev = yield* Alchemy.ALCHEMY_DEV;

  const project = yield* Neon.Project("database", {
    name: "mason",
    region: "aws-eu-central-1",
  });

  const mainBranch = yield* Neon.Branch("database-main-branch", {
    project,
  });

  const devBranch = yield* Neon.Branch("database-dev-branch", {
    project,
    parentBranch: mainBranch,
  });

  const branch = isDev ? devBranch : mainBranch;

  return { project, branch };
});

export const Hyperdrive = Effect.gen(function* () {
  const { branch } = yield* Database;

  return yield* Cloudflare.Hyperdrive.Connection("hyperdrive", {
    origin: branch.origin,
    dev: branch.origin,
    caching: {
      disabled: true,
    },
  });
});
