import * as Alchemy from "alchemy";
import { Config, Effect, Schema } from "effect";

export const workerNames = { api: "recount-api", web: "recount-web" };

export const previewNumber = (stage: string): number | undefined => {
  const match = /^pr-(?<number>[1-9][0-9]*)$/u.exec(stage);

  if (!match || match[0] !== stage) {
    return undefined;
  }

  const number = Number(match.groups?.number);

  return Number.isSafeInteger(number) ? number : undefined;
};

export const previewOrigin = (
  stage: string,
  worker: string,
  subdomain: string
) => {
  if (previewNumber(stage) === undefined) {
    throw new Error("Invalid preview stage.");
  }

  return `https://${stage}-${worker}.${subdomain}.workers.dev`;
};

export const resolveStage = (
  stage: string,
  isDev: boolean,
  isPreviewOnly = false
) => {
  if (isPreviewOnly && (isDev || previewNumber(stage) === undefined)) {
    throw new Error("Preview removal requires a canonical pr-<number> stage.");
  }

  if (isDev && stage !== "production" && previewNumber(stage) === undefined) {
    return {
      stage: "local",
      alchemyStage: stage,
      webDomain: null,
      clientApiDomain: null,
      workersDev: true,
    } as const;
  }

  if (!isDev && stage === "production") {
    return {
      stage: "production",
      alchemyStage: stage,
      workersDev: { enabled: false, previewsEnabled: true },
    } as const;
  }

  if (!isDev && previewNumber(stage) !== undefined) {
    return {
      stage: "preview",
      alchemyStage: stage,
    } as const;
  }

  throw new Error(
    "Remote stages must be production or pr-<number>; dev must use a separate local stage."
  );
};

export const deploymentFor = Effect.fnUntraced(function* (
  stage: string,
  isDev: boolean
) {
  const target = resolveStage(stage, isDev);

  if (target.stage === "local") {
    return target;
  }

  if (target.stage === "production") {
    const webDomain = yield* Config.schema(
      Schema.NonEmptyString,
      "RECOUNT_WEB_DOMAIN"
    );

    const clientApiDomain = yield* Config.schema(
      Schema.NonEmptyString,
      "RECOUNT_API_DOMAIN"
    );

    return {
      ...target,
      webDomain,
      clientApiDomain,
      webOrigin: `https://${webDomain}`,
      apiOrigin: `https://${clientApiDomain}`,
    };
  }

  const subdomain = yield* Config.schema(
    Schema.NonEmptyString,
    "CLOUDFLARE_WORKERS_SUBDOMAIN"
  );

  return {
    ...target,
    webOrigin: previewOrigin(stage, workerNames.web, subdomain),
    apiOrigin: previewOrigin(stage, workerNames.api, subdomain),
  };
});

export const deployment = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack;
  const isDev = yield* Alchemy.ALCHEMY_DEV;

  return yield* deploymentFor(stage, isDev).pipe(Effect.orDie);
});
