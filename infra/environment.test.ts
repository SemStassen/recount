import { describe, expect, it } from "vite-plus/test";

import {
  previewNumber,
  previewOrigin,
  resolveDeployment,
  workerNames,
} from "./environment.ts";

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
    expect(resolveDeployment("pr-123", false, "recount")).toStrictEqual({
      stage: "preview",
      alchemyStage: "pr-123",
      webOrigin: "https://pr-123-recount-web.recount.workers.dev",
    });
    expect(previewOrigin("pr-123", "recount", workerNames.api)).toBe(
      "https://pr-123-recount-api.recount.workers.dev"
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

  it("requires an explicit valid account subdomain", () => {
    expect(() => resolveDeployment("pr-1", false)).toThrow(
      "Remote stages must be production or pr-<number>"
    );
    expect(() => previewOrigin("pr-1", "bad.example", workerNames.web)).toThrow(
      "Invalid preview stage or Workers subdomain"
    );
  });
});
