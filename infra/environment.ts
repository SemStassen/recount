import * as Alchemy from "alchemy";
import { Config, Effect, Schema } from "effect";

import { projectSettings } from "./project-settings.ts";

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
  subdomain: string,
  worker: string
) => {
  if (
    previewNumber(stage) === undefined ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(subdomain)
  ) {
    throw new Error("Invalid preview stage or Workers subdomain.");
  }

  return `https://${stage}-${worker}.${subdomain}.workers.dev`;
};

export const resolveDeployment = (
  stage: string,
  isDev: boolean,
  subdomain?: string
) => {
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
      webDomain: projectSettings.webDomain,
      clientApiDomain: projectSettings.clientApiDomain,
      webOrigin: `https://${projectSettings.webDomain}`,
      workersDev: { enabled: false, previewsEnabled: true },
    } as const;
  }

  if (
    !isDev &&
    previewNumber(stage) !== undefined &&
    subdomain !== undefined &&
    subdomain !== ""
  ) {
    return {
      stage: "preview",
      alchemyStage: stage,
      webOrigin: previewOrigin(stage, subdomain, workerNames.web),
    } as const;
  }

  throw new Error(
    "Remote stages must be production or pr-<number>; dev must use a separate local stage."
  );
};

export const deployment = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack;
  const isDev = yield* Alchemy.ALCHEMY_DEV;

  const subdomain =
    !isDev && previewNumber(stage) !== undefined
      ? yield* Config.schema(
          Schema.NonEmptyString,
          "CLOUDFLARE_WORKERS_SUBDOMAIN"
        )
      : undefined;

  return resolveDeployment(stage, isDev, subdomain);
});
