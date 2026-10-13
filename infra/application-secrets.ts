import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";

export const applicationSecretsStack = "RecountSecrets";

export const applicationSecretIds = {
  auth: "auth-secret",
  encryption: "encryption-key",
};

export const applicationSecretEnvironment = (stage: string) => {
  if (stage !== "production" && stage !== "preview") {
    throw new Error(
      "Application secrets stages must be production or preview."
    );
  }

  return stage;
};

export const applicationSecretReferences = (environment: string) =>
  Effect.all(
    {
      auth: Cloudflare.SecretsStore.Secret.ref(applicationSecretIds.auth, {
        stack: applicationSecretsStack,
        stage: applicationSecretEnvironment(environment),
      }),
      encryption: Cloudflare.SecretsStore.Secret.ref(
        applicationSecretIds.encryption,
        {
          stack: applicationSecretsStack,
          stage: applicationSecretEnvironment(environment),
        }
      ),
    },
    { concurrency: "unbounded" }
  );
