import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect, Layer, Schema } from "effect";

// Public project settings. Provider credentials belong in Alchemy profiles.
export const projectSettings = {
  cloudflareAccountId: "326fc55663ac0a752f64985c585bbdb9",
  zone: "recount.dev",
  webDomain: "app.recount.dev",
  clientApiDomain: "client-api.recount.dev",
  workersSubdomain: "semstassen",
  neonOrgId: "org-misty-truth-07225117",
  posthog: {
    // The owner requested keeping the placeholder until a project exists.
    key: "phc_xxx",
    host: "https://eu.i.posthog.com",
  },
};

class DeploymentAccountError extends Schema.TaggedError<DeploymentAccountError>()(
  "DeploymentAccountError",
  { message: Schema.String }
) {}

export const deploymentAccount = Effect.gen(function* () {
  const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;

  const orgId = yield* Config.String("NEON_ORG_ID").pipe(
    Config.withDefault(projectSettings.neonOrgId)
  );

  if (accountId !== projectSettings.cloudflareAccountId) {
    return yield* new DeploymentAccountError({
      message: `Cloudflare account ${accountId} does not match Recount's configured account. Check the default profile and exported credentials.`,
    });
  }

  if (orgId !== projectSettings.neonOrgId) {
    return yield* new DeploymentAccountError({
      message: "NEON_ORG_ID does not match Recount's configured organization.",
    });
  }

  return { accountId, orgId };
});

// Check ownership before the state store can bootstrap or application resources
// can be planned. Local development uses filesystem state instead.
export const remoteState = Layer.unwrap(
  deploymentAccount.pipe(Effect.as(Cloudflare.state()), Effect.orDie)
).pipe(Layer.provide(Cloudflare.CloudflareApiLive()), Layer.orDie);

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
