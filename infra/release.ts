import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { AuthProviders, withProfileOverride } from "alchemy/Auth";
import * as Cloudflare from "alchemy/Cloudflare";
import {
  ConfigProvider,
  Console,
  Effect,
  FileSystem,
  Layer,
  Schedule,
  Schema,
} from "effect";
import { Argument, Command, Prompt } from "effect/cli";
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

class ReleaseError extends Schema.TaggedError<ReleaseError>()("ReleaseError", {
  message: Schema.String,
}) {}

const root = `${import.meta.dirname}/..`;

const checkout = Effect.gen(function* () {
  const spawner = yield* ChildProcessSpawner;

  const status = yield* spawner.string(
    ChildProcess.make("git", ["status", "--porcelain"], { cwd: root })
  );

  if (status.trim() !== "") {
    return yield* new ReleaseError({
      message:
        "Commit or stash your changes before deploying; releases must match a clean commit.",
    });
  }

  return (yield* spawner.string(
    ChildProcess.make("git", ["rev-parse", "HEAD"], { cwd: root })
  )).trim();
});

const verify = Effect.fn("verifyDeployment")(function* (
  stage: string,
  commit: string
) {
  const target = resolveDeployment(
    stage,
    false,
    projectSettings.workersSubdomain
  );

  if (target.stage === "local") {
    return yield* new ReleaseError({
      message: "Only remote deployments can be verified.",
    });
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

      const html = await page.text();

      if (
        !hasHealthyDatabase ||
        !health.ok ||
        !page.ok ||
        health.headers.get("X-Recount-Commit") !== commit ||
        health.headers.get("Access-Control-Allow-Origin") !== web ||
        health.headers.get("Access-Control-Allow-Credentials") !== "true" ||
        !html.includes(`name="recount-commit" content="${commit}"`)
      ) {
        throw new ReleaseError({ message: "Deployment verification failed." });
      }
    },
    catch: () =>
      new ReleaseError({
        message:
          "Could not verify database health, deployed commit, frontend, and CORS. Inspect the deployment before retrying; applied migrations are not rolled back.",
      }),
  }).pipe(
    Effect.retry(
      Schedule.recurs(11).pipe(
        Schedule.addDelay(() => Effect.succeed("5 seconds"))
      )
    )
  );

  return yield* Console.log(
    `Verified ${commit}\nWeb: ${web}\nAPI: ${api}/health`
  );
});

export const release = Effect.fn("release")(function* <E, R>(
  stage: string,
  shouldRemove: boolean,
  confirm: (message: string) => Effect.Effect<boolean, E, R>
) {
  if (
    (stage !== "production" && previewNumber(stage) === undefined) ||
    (shouldRemove && stage === "production")
  ) {
    return yield* new ReleaseError({
      message:
        "Use production or a canonical pr-<number> stage; only PR previews can be removed.",
    });
  }

  const spawner = yield* ChildProcessSpawner;
  const fs = yield* FileSystem.FileSystem;

  const gitDirectory = (yield* spawner.string(
    ChildProcess.make(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      { cwd: root }
    )
  )).trim();

  const lock = `${gitDirectory}/recount-release.lock`;

  yield* Effect.acquireRelease(
    fs.makeDirectory(lock).pipe(
      Effect.mapError(
        () =>
          new ReleaseError({
            message: `Cannot acquire release lock ${lock}. Another release may be running. If a previous process crashed, confirm it has stopped before removing the lock directory.`,
          })
      )
    ),
    () => fs.remove(lock, { recursive: true }).pipe(Effect.orDie)
  );
  const commit = shouldRemove ? "" : yield* checkout;
  const { accountId, orgId } = yield* deploymentAccount;

  yield* Console.log(`Cloudflare: ${accountId}\nNeon organization: ${orgId}`);

  const env = {
    DEPLOYMENT_SHA: commit,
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
      return yield* new ReleaseError({
        message: `${command} failed (${code}); release stopped.`,
      });
    }

    return yield* Effect.void;
  });

  const alchemy = ["--no-env-file", "x", "--bun", "--no-install", "alchemy"];
  const target = ["--stage", stage, "--profile", "default"];

  if (!shouldRemove) {
    yield* Console.log(`Checking ${commit} for ${stage} ...`);
    yield* run("vp", ["run", "ready"]);
    yield* run(process.execPath, [...alchemy, "plan", ...target]);
  }

  if (
    !(yield* confirm(
      shouldRemove
        ? `Remove ${stage}, including its preview database?`
        : `Deploy checked commit ${commit.slice(0, 7)} to ${stage}?`
    ))
  ) {
    yield* Console.log(
      "Cancelled; application deployment was not applied. Alchemy may have initialized or upgraded its shared state during planning."
    );

    return yield* Effect.void;
  }

  if (!shouldRemove && (yield* checkout) !== commit) {
    return yield* new ReleaseError({
      message: "Checkout changed after verification. Run the release again.",
    });
  }

  yield* run(process.execPath, [
    ...alchemy,
    shouldRemove ? "destroy" : "deploy",
    ...target,
    "--yes",
  ]);

  return yield* shouldRemove
    ? Console.log(
        `Removed ${stage}, including its keys and database. Production remains intact.`
      )
    : verify(stage, commit);
}, Effect.scoped);

const confirm = (message: string) =>
  Prompt.Confirm({ message, initial: false });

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
    Command.make("deploy", {}, () =>
      release("production", false, confirm)
    ).pipe(
      Command.withDescription("Check, plan, deploy, and verify production")
    ),
    Command.make("preview", { number }, ({ number: pr }) =>
      release(`pr-${pr}`, false, confirm)
    ).pipe(Command.withDescription("Create or update an on-demand PR preview")),
    Command.make("remove", { number }, ({ number: pr }) =>
      release(`pr-${pr}`, true, confirm)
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
