import * as Alchemy from "alchemy";
import { ConfigProvider, Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { deployment } from "./environment.ts";

// Match the context available in both stack evaluation and the Worker bridge.
const resolveDeployment = (stage: string, isDev: boolean) =>
  Effect.runSync(
    deployment.pipe(
      Effect.provideService(Alchemy.Stack, {
        name: "Recount",
        stage,
        resources: {},
        bindings: {},
        actions: {},
      }),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromUnknown({ ALCHEMY_DEV: String(isDev) })
      )
    )
  );

describe("deployment stage isolation", () => {
  it("resolves production domains and disables workers.dev", () => {
    expect(resolveDeployment("production", false)).toStrictEqual({
      stage: "production",
      alchemyStage: "production",
      webDomain: "app.recount.dev",
      clientApiDomain: "client-api.recount.dev",
      webOrigin: "https://app.recount.dev",
      workersDev: false,
    });
  });

  it("keeps the local target separate from its Alchemy state stage", () => {
    expect(resolveDeployment("dev_sem", true)).toStrictEqual({
      stage: "local",
      alchemyStage: "dev_sem",
      webDomain: null,
      clientApiDomain: null,
      workersDev: true,
    });
  });

  it("rejects remote deployment outside production", () => {
    expect(() => resolveDeployment("staging", false)).toThrow(
      "Only the production stage may be deployed"
    );
  });

  it("rejects local dev against production state", () => {
    expect(() => resolveDeployment("production", true)).toThrow(
      "dev must use a separate stage"
    );
  });
});
