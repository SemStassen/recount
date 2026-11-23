import { LinearCredentials } from "@recount/domain/connector";
import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

import { EncryptedValue } from "#encryption";

export const IntegrationCredentialsRow = Schema.Struct({
  integrationId: IntegrationId,
  credentials: Schema.RedactedFromValue(EncryptedValue),
});

/** The row's Integration holds the provider, so only the secrets are stored. */
export const LinearSecretsJson = Schema.fromJsonString(
  LinearCredentials.fields.secrets
);
