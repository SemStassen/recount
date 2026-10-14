import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect } from "effect";

// Public project settings. Provider credentials belong in Alchemy profiles.
export const projectSettings = {
  cloudflareAccountId: "",
  secretsStoreId: "",
  zone: "recount.dev",
  webDomain: "app.recount.dev",
  clientApiDomain: "client-api.recount.dev",
  workersSubdomain: "recount-account-not-configured",
  neonOrgId: "org-misty-truth-07225117",
  posthog: {
    // The owner requested keeping the placeholder until a project exists.
    key: "phc_xxx",
    host: "https://eu.i.posthog.com",
  },
};

export const deploymentAccount = Effect.gen(function* () {
  if (
    !projectSettings.cloudflareAccountId ||
    !projectSettings.secretsStoreId ||
    projectSettings.workersSubdomain === "recount-account-not-configured"
  ) {
    return yield* Effect.die(
      new Error(
        "Configure Recount's new Cloudflare account ID, Workers subdomain, and Secrets Store ID in deployment/config.ts before deploying."
      )
    );
  }

  const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;

  const orgId = yield* Config.String("NEON_ORG_ID").pipe(
    Config.withDefault(projectSettings.neonOrgId)
  );

  if (accountId !== projectSettings.cloudflareAccountId) {
    return yield* Effect.die(
      new Error(
        `Cloudflare account ${accountId} does not match Recount's configured account. Check the default profile and exported credentials.`
      )
    );
  }

  if (orgId !== projectSettings.neonOrgId) {
    return yield* Effect.die(
      new Error("NEON_ORG_ID does not match Recount's configured organization.")
    );
  }

  return { accountId, orgId };
});

export const workerNames = { api: "recount-api", web: "recount-web" };

export const previewNumber = (stage: string): number | undefined => {
  const match = /^pr-(?<number>[1-9][0-9]*)$/u.exec(stage);

  if (!match || match[0] !== stage) {
    return undefined;
  }

  const number = Number(match.groups?.number);

  return Number.isSafeInteger(number) ? number : undefined;
};

export const previewOrigin = (stage: string, worker: string) => {
  if (previewNumber(stage) === undefined) {
    throw new Error("Invalid preview stage.");
  }

  return `https://${stage}-${worker}.${projectSettings.workersSubdomain}.workers.dev`;
};

export const resolveDeployment = (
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
      webDomain: projectSettings.webDomain,
      clientApiDomain: projectSettings.clientApiDomain,
      webOrigin: `https://${projectSettings.webDomain}`,
      workersDev: { enabled: false, previewsEnabled: true },
    } as const;
  }

  if (!isDev && previewNumber(stage) !== undefined) {
    return {
      stage: "preview",
      alchemyStage: stage,
      webOrigin: previewOrigin(stage, workerNames.web),
    } as const;
  }

  throw new Error(
    "Remote stages must be production or pr-<number>; dev must use a separate local stage."
  );
};

export const deployment = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack;
  const isDev = yield* Alchemy.ALCHEMY_DEV;

  return resolveDeployment(stage, isDev);
});
