import { LinearCredentialsValue } from "@recount/domain/integrations";
import { Schema } from "effect";

export const LinearCredentials = Schema.RedactedFromValue(
  LinearCredentialsValue
);

export type LinearCredentials = typeof LinearCredentials.Type;
