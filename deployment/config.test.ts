import * as Cloudflare from "alchemy/Cloudflare";
import { ConfigProvider, Effect, Redacted } from "effect";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import {
  deploymentAccount,
  projectSettings,
  previewNumber,
  previewOrigin,
  resolveDeployment,
  workerNames,
} from "./config.ts";

describe("deployment configuration", () => {
  const originalSettings = { ...projectSettings };

  beforeEach(() => {
    Object.assign(projectSettings, {
      cloudflareAccountId: "test-account",
      secretsStoreId: "test-store",
      workersSubdomain: "recount-test",
    });
  });

  afterEach(() => {
    Object.assign(projectSettings, originalSettings);
  });

  describe("deployment stage isolation", () => {
    it("keeps production on its custom domains", () => {
      expect(resolveDeployment("production", false)).toMatchObject({
        stage: "production",
        workersDev: { enabled: false, previewsEnabled: true },
        webOrigin: "https://app.recount.dev",
      });
    });

    it("keeps local development away from cloud stages", () => {
      expect(resolveDeployment("dev_sem", true)).toMatchObject({
        stage: "local",
      });
      expect(() => resolveDeployment("production", true)).toThrow(
        "Remote stages must be production or pr-<number>"
      );
      expect(() => resolveDeployment("pr-1", true)).toThrow(
        "Remote stages must be production or pr-<number>"
      );
    });

    it("uses one canonical preview identity for URLs and state", () => {
      expect(resolveDeployment("pr-123", false)).toStrictEqual({
        stage: "preview",
        alchemyStage: "pr-123",
        webOrigin: "https://pr-123-recount-web.recount-test.workers.dev",
      });
      expect(previewOrigin("pr-123", workerNames.api)).toBe(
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
      expect(() => resolveDeployment(stage, false, true)).toThrow(
        "Preview removal requires a canonical pr-<number> stage."
      );
    });

    it("allows preview cleanup without injected subdomain configuration", () => {
      expect(resolveDeployment("pr-8", false, true)).toMatchObject({
        stage: "preview",
      });
      expect(() => resolveDeployment("dev_sem", true, true)).toThrow(
        "Preview removal requires"
      );
    });
  });

  describe("deployment account guards", () => {
    it("rejects an unconfigured account before resolving credentials", async () => {
      projectSettings.cloudflareAccountId = "";
      await expect(
        Effect.runPromise(
          deploymentAccount.pipe(
            Effect.provideService(
              Cloudflare.CloudflareEnvironment,
              Effect.die(new Error("Credentials should not be resolved"))
            )
          )
        )
      ).rejects.toThrow("Configure Recount's new Cloudflare account");
    });

    it.each([
      ["another-account", projectSettings.neonOrgId],
      ["test-account", "another-organization"],
    ])("rejects incorrect provider identity", async (accountId, orgId) => {
      await expect(
        Effect.runPromise(
          deploymentAccount.pipe(
            Effect.provideService(
              Cloudflare.CloudflareEnvironment,
              Effect.succeed({
                type: "apiToken" as const,
                apiToken: Redacted.make("unused-test-token"),
                accountId,
                source: { type: "env" as const },
              })
            ),
            Effect.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnvRecord({ NEON_ORG_ID: orgId })
              )
            )
          )
        )
      ).rejects.toThrow("does not match Recount's configured");
    });
  });
});
