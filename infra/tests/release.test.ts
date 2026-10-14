import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import * as BunServices from "@effect/platform-bun/BunServices";
import * as Cloudflare from "alchemy/Cloudflare";
import { ConfigProvider, Effect, Layer, Predicate, Redacted } from "effect";
import type * as ChildProcess from "effect/process/ChildProcess";
import {
  ChildProcessSpawner,
  ExitCode,
} from "effect/process/ChildProcessSpawner";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { projectSettings } from "../config.ts";
import { release } from "../release.ts";

const directories: Array<string> = [];

const harness = () => {
  const gitDirectory = mkdtempSync(path.join(tmpdir(), "recount-release-"));
  directories.push(gitDirectory);

  const state = {
    dirty: false,
    commit: "a".repeat(40),
    failChecks: false,
    accountId: projectSettings.cloudflareAccountId,
    orgId: projectSettings.neonOrgId,
  };

  const commands: Array<ChildProcess.StandardCommand> = [];

  const layer = Layer.effect(
    ChildProcessSpawner,
    Effect.gen(function* () {
      const actual = yield* ChildProcessSpawner;

      return ChildProcessSpawner.of({
        ...actual,
        string: (command) =>
          Effect.sync(() => {
            if (
              !Predicate.isTagged(command, "StandardCommand") ||
              command.command !== "git"
            ) {
              throw new Error("Unexpected command in release test.");
            }

            if (command.args[0] === "status") {
              return state.dirty ? " M file.ts" : "";
            }

            if (command.args.includes("--git-common-dir")) {
              return gitDirectory;
            }

            return state.commit;
          }),
        exitCode: (command) =>
          Effect.sync(() => {
            if (!Predicate.isTagged(command, "StandardCommand")) {
              throw new Error("Unexpected pipeline in release test.");
            }

            commands.push(command);

            return ExitCode(
              command.command === "vp" && state.failChecks ? 1 : 0
            );
          }),
      });
    }).pipe(Effect.provide(BunServices.layer))
  );

  return {
    state,
    commands,
    lock: `${gitDirectory}/recount-release.lock`,
    run: async (
      stage: string,
      shouldRemove: boolean,
      confirm: () => Effect.Effect<boolean>
    ) => {
      await Effect.runPromise(
        release(stage, shouldRemove, confirm).pipe(
          Effect.provide(layer.pipe(Layer.provideMerge(BunServices.layer))),
          Effect.provideService(
            Cloudflare.CloudflareEnvironment,
            Effect.sync(() => ({
              type: "apiToken" as const,
              apiToken: Redacted.make("unused-test-token"),
              accountId: state.accountId,
              source: { type: "env" as const },
            }))
          ),
          Effect.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnvRecord({ NEON_ORG_ID: state.orgId })
            )
          )
        )
      );
    },
  };
};

describe("manual release guards", () => {
  afterEach(() => {
    vi.restoreAllMocks();

    for (const directory of directories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("serializes releases across stages and releases the lock after cancellation", async () => {
    const h = harness();
    await h.run("production", false, () =>
      Effect.promise(async () => {
        expect(existsSync(h.lock)).toBe(true);
        await expect(
          h.run("pr-8", true, () => Effect.succeed(true))
        ).rejects.toThrow("Cannot acquire release lock");
        expect(existsSync(h.lock)).toBe(true);

        return false;
      })
    );
    expect(existsSync(h.lock)).toBe(false);
    await h.run("pr-8", true, () => Effect.succeed(false));
    expect(existsSync(h.lock)).toBe(false);
  });

  it.each(["accountId", "orgId"] as const)(
    "rejects a different %s before checking or changing infrastructure",
    async (setting) => {
      const h = harness();
      h.state[setting] = "another-account";
      await expect(
        h.run("production", false, () => Effect.succeed(true))
      ).rejects.toThrow("does not match Recount's configured");
      expect(h.commands).toHaveLength(0);
    }
  );

  it.each(["production", "pr-8"])(
    "deploys and verifies the checked commit for %s",
    async (stage) => {
      const h = harness();

      const web =
        stage === "production"
          ? "https://app.recount.dev"
          : "https://pr-8-recount-web.semstassen.workers.dev";

      const api =
        stage === "production"
          ? "https://client-api.recount.dev"
          : "https://pr-8-recount-api.semstassen.workers.dev";

      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          Response.json(
            { status: "ok" },
            {
              headers: {
                "X-Recount-Commit": h.state.commit,
                "Access-Control-Allow-Origin": web,
                "Access-Control-Allow-Credentials": "true",
              },
            }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            `<meta name="recount-commit" content="${h.state.commit}">`
          )
        );

      await h.run(stage, false, () => Effect.succeed(true));

      const deployment = h.commands.find((command) =>
        command.args.includes("deploy")
      );

      expect(deployment?.options.env?.DEPLOYMENT_SHA).toBe(h.state.commit);
      expect(deployment?.options.env?.CLOUDFLARE_WORKERS_SUBDOMAIN).toBe(
        "semstassen"
      );
      expect(fetchMock.mock.calls.map(([url]) => url)).toStrictEqual([
        `${api}/health`,
        web,
      ]);
    }
  );

  it("rejects a dirty checkout before running checks or infrastructure commands", async () => {
    const h = harness();
    h.state.dirty = true;
    await expect(
      h.run("production", false, () => Effect.succeed(true))
    ).rejects.toThrow("Commit or stash");
    expect(h.commands).toHaveLength(0);
  });

  it("stops failed checks before planning or deploying", async () => {
    const h = harness();
    h.state.failChecks = true;
    await expect(
      h.run("production", false, () => Effect.succeed(true))
    ).rejects.toThrow("release stopped");
    expect(h.commands.map((command) => command.command)).toStrictEqual(["vp"]);
    expect(existsSync(h.lock)).toBe(false);
  });

  it("does not deploy when the checked commit changes before confirmation", async () => {
    const h = harness();
    await expect(
      h.run("pr-8", false, () =>
        Effect.sync(() => {
          h.state.commit = "b".repeat(40);

          return true;
        })
      )
    ).rejects.toThrow("Checkout changed");
    expect(h.commands.some((command) => command.args.includes("deploy"))).toBe(
      false
    );
  });

  it("allows cancellation after planning without deploying", async () => {
    const h = harness();
    await h.run("production", false, () => Effect.succeed(false));
    expect(h.commands.some((command) => command.args.includes("plan"))).toBe(
      true
    );
    expect(h.commands.some((command) => command.args.includes("deploy"))).toBe(
      false
    );
  });

  it.each([
    "production",
    "pr-0",
    "pr-01",
    "pr-8/production",
    "pr-9007199254740992",
  ])("cannot destroy unsafe target %s", async (stage) => {
    const h = harness();
    await expect(
      h.run(stage, true, () => Effect.succeed(true))
    ).rejects.toThrow("only PR previews");
    expect(h.commands).toHaveLength(0);
  });

  it("removes only the selected preview using the default profile", async () => {
    const h = harness();
    h.state.dirty = true;
    await h.run("pr-8", true, () => Effect.succeed(true));
    expect(h.commands).toHaveLength(1);
    expect(h.commands[0]?.args).toContain("destroy");
    expect(h.commands[0]?.args.slice(-5)).toStrictEqual([
      "--stage",
      "pr-8",
      "--profile",
      "default",
      "--yes",
    ]);
  });
});
