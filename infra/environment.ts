import * as Alchemy from "alchemy";
import { Effect } from "effect";

const webDomain = "app.recount.dev";

const clientApiDomain = "client-api.recount.dev";

const production = {
  stage: "production",
  webDomain,
  clientApiDomain,
  webOrigin: `https://${webDomain}`,
  workersDev: false,
} as const;

const local = {
  stage: "local",
  webDomain: null,
  clientApiDomain: null,
  workersDev: true,
} as const;

export const deployment = Effect.gen(function* () {
  const { stage: alchemyStage } = yield* Alchemy.Stack;
  const isDev = yield* Alchemy.ALCHEMY_DEV;

  if (
    (isDev && alchemyStage === "production") ||
    (!isDev && alchemyStage !== "production")
  ) {
    return yield* Effect.die(
      new Error(
        "Only the production stage may be deployed; dev must use a separate stage."
      )
    );
  }

  return isDev ? { ...local, alchemyStage } : { ...production, alchemyStage };
});
