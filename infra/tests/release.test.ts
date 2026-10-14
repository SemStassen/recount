import * as BunServices from "@effect/platform-bun/BunServices";
import * as Cloudflare from "alchemy/Cloudflare";
import { ConfigProvider, Effect, Layer, Predicate, Redacted } from "effect";
import { FetchHttpClient } from "effect/http";
import type * as ChildProcess from "effect/process/ChildProcess";
import {
  ChildProcessSpawner,
  ExitCode,
} from "effect/process/ChildProcessSpawner";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { projectSettings } from "../config.ts";
import { release } from "../release.ts";

const harness = () => {
  const state = {
    dirty: false,
    commit: "a".repeat(40),
    failChecks: false,
    changeCommitDuringChecks: false,
    alchemyExitCode: 0,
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

            return state.commit;
          }),
        exitCode: (command) =>
          Effect.sync(() => {
            if (!Predicate.isTagged(command, "StandardCommand")) {
              throw new Error("Unexpected pipeline in release test.");
            }

            commands.push(command);

            if (command.command === "vp") {
              if (state.changeCommitDuringChecks) {
                state.commit = "b".repeat(40);
              }

              return ExitCode(state.failChecks ? 1 : 0);
            }

            return ExitCode(state.alchemyExitCode);
          }),
      });
    }).pipe(Effect.provide(BunServices.layer))
  );

  return {
    state,
    commands,
    run: async (stage: string, shouldRemove: boolean) => {
      await Effect.runPromise(
        release(stage, shouldRemove).pipe(
          Effect.provide(
            Layer.merge(
              layer,
              FetchHttpClient.layer.pipe(
                Layer.provide(
                  Layer.succeed(FetchHttpClient.Fetch, globalThis.fetch)
                )
              )
            )
          ),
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
  afterEach(() => vi.restoreAllMocks());

  it.each(["accountId", "orgId"] as const)(
    "rejects a different %s before checking or changing infrastructure",
    async (setting) => {
      const h = harness();
      h.state[setting] = "another-account";
      await expect(h.run("production", false)).rejects.toThrow(
        "does not match Recount's configured"
      );
      expect(h.commands).toHaveLength(0);
    }
  );

  it.each(["production", "pr-8"])(
    "deploys and verifies health and CORS for %s",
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
                "Access-Control-Allow-Origin": web,
                "Access-Control-Allow-Credentials": "true",
              },
            }
          )
        )
        .mockResolvedValueOnce(
          new Response("<!doctype html><title>Recount</title>")
        );

      await h.run(stage, false);

      const deployment = h.commands.find((command) =>
        command.args.includes("deploy")
      );

      expect(h.commands).toHaveLength(2);
      expect(deployment?.args).not.toContain("--yes");
      expect(h.commands.some((command) => command.args.includes("plan"))).toBe(
        false
      );
      expect(deployment?.options.stdin).toBe("inherit");
      expect(deployment?.options.env?.CLOUDFLARE_WORKERS_SUBDOMAIN).toBe(
        "semstassen"
      );
      expect(
        fetchMock.mock.calls.map(([url]) =>
          url instanceof URL ? url.href : url
        )
      ).toStrictEqual([`${api}/health`, new URL(web).href]);
    }
  );

  it("rejects a dirty checkout before running checks or infrastructure commands", async () => {
    const h = harness();
    h.state.dirty = true;
    await expect(h.run("production", false)).rejects.toThrow("Commit or stash");
    expect(h.commands).toHaveLength(0);
  });

  it("stops failed checks before planning or deploying", async () => {
    const h = harness();
    h.state.failChecks = true;
    await expect(h.run("production", false)).rejects.toThrow("release stopped");
    expect(h.commands.map((command) => command.command)).toStrictEqual(["vp"]);
  });

  it("stops when checks change the checkout", async () => {
    const h = harness();
    h.state.changeCommitDuringChecks = true;
    await expect(h.run("pr-8", false)).rejects.toThrow("Checkout changed");
    expect(h.commands).toHaveLength(1);
  });

  it("stops without health verification when Alchemy approval is declined", async () => {
    const h = harness();
    h.state.alchemyExitCode = 1;
    const fetchMock = vi.spyOn(globalThis, "fetch");
    await expect(h.run("production", false)).rejects.toThrow("release stopped");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    "production",
    "pr-0",
    "pr-01",
    "pr-8/production",
    "pr-9007199254740992",
  ])("cannot destroy unsafe target %s", async (stage) => {
    const h = harness();
    await expect(h.run(stage, true)).rejects.toThrow("only PR previews");
    expect(h.commands).toHaveLength(0);
  });

  it("removes only the selected preview using the default profile", async () => {
    const h = harness();
    h.state.dirty = true;
    await h.run("pr-8", true);
    expect(h.commands).toHaveLength(1);
    expect(h.commands[0]?.args).toContain("destroy");
    expect(h.commands[0]?.args.slice(-4)).toStrictEqual([
      "--stage",
      "pr-8",
      "--profile",
      "default",
    ]);
  });
});
