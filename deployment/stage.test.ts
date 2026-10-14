import { ConfigProvider, Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  deploymentFor,
  previewNumber,
  previewWebOrigin,
  resolveStage,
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
      expect(
        previewWebOrigin(
          "pr-123",
          "https://pr-123-recount-api.recount-test.workers.dev"
        )
      ).toBe("https://pr-123-recount-web.recount-test.workers.dev");
    });

    it.each([
      "https://pr-124-recount-api.recount-test.workers.dev",
      "https://recount-api.recount-test.workers.dev",
      "https://pr-123-recount-api.example.com",
      "http://pr-123-recount-api.recount-test.workers.dev",
    ])("rejects an API URL outside this preview: %s", (url) => {
      expect(() => previewWebOrigin("pr-123", url)).toThrow(
        "Invalid API preview URL"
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
        RECOUNT_CLIENT_API_DOMAIN: "client-api.recount.dev",
      })
    );

    it("resolves production settings while previews need no account configuration", async () => {
      const targets = await Effect.runPromise(
        Effect.all(
          [deploymentFor("production", false), deploymentFor("pr-123", false)],
          { concurrency: 2 }
        ).pipe(Effect.provide(config))
      );

      expect(targets).toMatchObject([
        {
          webOrigin: "https://app.recount.dev",
          clientApiDomain: "client-api.recount.dev",
        },
        {
          stage: "preview",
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
