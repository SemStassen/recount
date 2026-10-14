import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { AuthProviders, withProfileOverride } from "alchemy/Auth";
import * as Cloudflare from "alchemy/Cloudflare";
import {
  ConfigProvider,
  Console,
  Effect,
  Layer,
  Schedule,
  Schema,
} from "effect";
import { Argument, Command } from "effect/cli";
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";

import {
  deploymentAccount,
  projectSettings,
  previewNumber,
  previewOrigin,
  resolveDeployment,
  workerNames,
} from "./config.ts";

class DeploymentVerificationError extends Schema.TaggedError<DeploymentVerificationError>()(
  "DeploymentVerificationError",
  { message: Schema.String }
) {}

const root = `${import.meta.dirname}/..`;

const checkout = Effect.gen(function* () {
  const spawner = yield* ChildProcessSpawner;

  const status = yield* spawner.string(
    ChildProcess.make("git", ["status", "--porcelain"], { cwd: root })
  );

  if (status.trim() !== "") {
    return yield* Effect.die(
      new Error(
        "Commit or stash your changes before deploying; releases must match a clean commit."
      )
    );
  }

  return (yield* spawner.string(
    ChildProcess.make("git", ["rev-parse", "HEAD"], { cwd: root })
  )).trim();
});

const verify = Effect.fn("verifyDeployment")(function* (stage: string) {
  const target = resolveDeployment(
    stage,
    false,
    projectSettings.workersSubdomain
  );

  if (target.stage === "local") {
    return yield* Effect.die(
      new Error("Only remote deployments can be verified.")
    );
  }

  const web = target.webOrigin;

  const api =
    target.stage === "production"
      ? `https://${target.clientApiDomain}`
      : previewOrigin(stage, projectSettings.workersSubdomain, workerNames.api);

  yield* Effect.tryPromise({
    try: async () => {
      const [health, page] = await Promise.all([
        fetch(`${api}/health`, {
          headers: { Origin: web },
          signal: AbortSignal.timeout(10_000),
        }),
        fetch(web, { signal: AbortSignal.timeout(10_000) }),
      ]);

      const hasHealthyDatabase = Schema.is(
        Schema.Struct({ status: Schema.Literal("ok") })
      )(await health.json());

      if (
        !hasHealthyDatabase ||
        !health.ok ||
        !page.ok ||
        health.headers.get("Access-Control-Allow-Origin") !== web ||
        health.headers.get("Access-Control-Allow-Credentials") !== "true"
      ) {
        throw new DeploymentVerificationError({
          message: "Deployment verification failed.",
        });
      }
    },
    catch: () =>
      new DeploymentVerificationError({
        message:
          "Could not verify database health, frontend, and CORS. Inspect the deployment before retrying; applied migrations are not rolled back.",
      }),
  }).pipe(
    Effect.retry(
      Schedule.recurs(11).pipe(
        Schedule.addDelay(() => Effect.succeed("5 seconds"))
      )
    ),
    Effect.orDie
  );

  return yield* Console.log(
    `Verified ${stage}\nWeb: ${web}\nAPI: ${api}/health`
  );
});

export const release = Effect.fn("release")(function* (
  stage: string,
  shouldRemove: boolean
) {
  if (
    (stage !== "production" && previewNumber(stage) === undefined) ||
    (shouldRemove && stage === "production")
  ) {
    return yield* Effect.die(
      new Error(
        "Use production or a canonical pr-<number> stage; only PR previews can be removed."
      )
    );
  }

  const spawner = yield* ChildProcessSpawner;
  const commit = shouldRemove ? "" : yield* checkout;
  const { accountId, orgId } = yield* deploymentAccount;

  yield* Console.log(`Cloudflare: ${accountId}\nNeon organization: ${orgId}`);

  const env = {
    CLOUDFLARE_WORKERS_SUBDOMAIN: projectSettings.workersSubdomain,
  };

  const run = Effect.fn("releaseCommand")(function* (
    command: string,
    args: Array<string>
  ) {
    const code = yield* spawner.exitCode(
      ChildProcess.make(command, args, {
        cwd: root,
        env,
        extendEnv: true,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
      })
    );

    if (code !== 0) {
      return yield* Effect.die(
        new Error(`${command} failed (${code}); release stopped.`)
      );
    }

    return yield* Effect.void;
  });

  const alchemy = ["--no-env-file", "x", "--bun", "--no-install", "alchemy"];
  const target = ["--stage", stage, "--profile", "default"];

  if (!shouldRemove) {
    yield* Console.log(`Checking ${commit} for ${stage} ...`);
    yield* run("vp", ["run", "ready"]);
  }

  if (!shouldRemove && (yield* checkout) !== commit) {
    return yield* Effect.die(
      new Error("Checkout changed after verification. Run the release again.")
    );
  }

  yield* run(process.execPath, [
    ...alchemy,
    shouldRemove ? "destroy" : "deploy",
    ...target,
  ]);

  return yield* shouldRemove
    ? Console.log(
        `Removed ${stage}, including its keys and database. Production remains intact.`
      )
    : verify(stage);
});

const number = Argument.String("pr-number").pipe(
  Argument.withSchema(
    Schema.String.check(
      Schema.isPattern(/^[1-9][0-9]*$/u, {
        message: "Use a positive PR number, for example 8.",
      })
    )
  )
);

const cli = Command.make("release").pipe(
  Command.withSubcommands([
    Command.make("deploy", {}, () => release("production", false)).pipe(
      Command.withDescription(
        "Check, deploy with Alchemy approval, and verify production"
      )
    ),
    Command.make("preview", { number }, ({ number: pr }) =>
      release(`pr-${pr}`, false)
    ).pipe(Command.withDescription("Create or update an on-demand PR preview")),
    Command.make("remove", { number }, ({ number: pr }) =>
      release(`pr-${pr}`, true)
    ).pipe(Command.withDescription("Remove a PR preview and its database")),
  ])
);

if (import.meta.main) {
  BunRuntime.runMain(
    Command.run(cli, { version: "0.0.0" }).pipe(
      Effect.provide(
        Cloudflare.CloudflareApiLive().pipe(
          Layer.provideMerge(BunServices.layer)
        )
      ),
      Effect.provideService(AuthProviders, {}),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        withProfileOverride(ConfigProvider.fromEnv(), "default")
      )
    )
  );
}
