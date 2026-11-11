import { IntegrationCredentialsId, IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

import { LinearCredentials } from "#capabilities/connector";

import { EncryptedValue } from "../../encryption/encryption.ts";

export const IntegrationCredentialsRow = Schema.Struct({
  id: IntegrationCredentialsId,
  integrationId: IntegrationId,
  credentials: Schema.RedactedFromValue(EncryptedValue),
});

/** The row's Integration holds the provider, so only the secrets are stored. */
export const LinearSecretsJson = Schema.fromJsonString(
  LinearCredentials.fields.secrets
);
