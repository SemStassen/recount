import { ConfigProvider, Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  deploymentFor,
  previewNumber,
  previewOrigin,
  resolveStage,
  workerNames,
} from "./stage.ts";

describe("deployment configuration", () => {
  describe("deployment stage isolation", () => {
    it("keeps production on its custom domains", () => {
      expect(resolveStage("production", false)).toMatchObject({
        stage: "production",
        workersDev: { enabled: false, previewsEnabled: true },
      });
    });

    it("keeps local development away from cloud stages", () => {
      expect(resolveStage("dev_sem", true)).toMatchObject({
        stage: "local",
      });
      expect(() => resolveStage("production", true)).toThrow(
        "Remote stages must be production or pr-<number>"
      );
      expect(() => resolveStage("pr-1", true)).toThrow(
        "Remote stages must be production or pr-<number>"
      );
    });

    it("uses one canonical preview identity for URLs and state", () => {
      expect(resolveStage("pr-123", false)).toStrictEqual({
        stage: "preview",
        alchemyStage: "pr-123",
      });
      expect(previewOrigin("pr-123", workerNames.api, "recount-test")).toBe(
        "https://pr-123-recount-api.recount-test.workers.dev"
      );
    });

    it.each([
      "production",
      "staging",
      "pr-0",
      "pr-01",
      "pr--1",
      "pr-1/production",
      "pr-9007199254740992",
      "pr-1\n",
    ])("rejects unsafe preview identity %s", (stage) => {
      expect(previewNumber(stage)).toBeUndefined();
    });

    it.each([
      "production",
      "staging",
      "pr-0",
      "pr-01",
      "pr-8/production",
      "pr-9007199254740992",
    ])("rejects non-preview removal stage %s", (stage) => {
      expect(() => resolveStage(stage, false, true)).toThrow(
        "Preview removal requires a canonical pr-<number> stage."
      );
    });

    it("allows preview cleanup without injected subdomain configuration", () => {
      expect(resolveStage("pr-8", false, true)).toMatchObject({
        stage: "preview",
      });
      expect(() => resolveStage("dev_sem", true, true)).toThrow(
        "Preview removal requires"
      );
    });
  });

  describe("native deployment settings", () => {
    const config = ConfigProvider.layer(
      ConfigProvider.fromEnvRecord({
        RECOUNT_WEB_DOMAIN: "app.recount.dev",
        RECOUNT_API_DOMAIN: "client-api.recount.dev",
        CLOUDFLARE_WORKERS_SUBDOMAIN: "recount-test",
      })
    );

    it("resolves configured production and isolated preview origins", async () => {
      const targets = await Effect.runPromise(
        Effect.all(
          [deploymentFor("production", false), deploymentFor("pr-123", false)],
          { concurrency: 2 }
        ).pipe(Effect.provide(config))
      );

      expect(targets).toMatchObject([
        {
          webOrigin: "https://app.recount.dev",
          apiOrigin: "https://client-api.recount.dev",
        },
        {
          webOrigin: "https://pr-123-recount-web.recount-test.workers.dev",
          apiOrigin: "https://pr-123-recount-api.recount-test.workers.dev",
        },
      ]);
    });

    it("keeps local development independent of remote settings", async () => {
      const target = await Effect.runPromise(
        deploymentFor("dev_sem", true).pipe(
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({})))
        )
      );

      expect(target.stage).toBe("local");
    });

    it("fails when required production settings are missing", async () => {
      await expect(
        Effect.runPromise(
          deploymentFor("production", false).pipe(
            Effect.provide(
              ConfigProvider.layer(ConfigProvider.fromEnvRecord({}))
            ),
            Effect.orDie
          )
        )
      ).rejects.toThrow("RECOUNT_WEB_DOMAIN");
    });
  });
});
