import { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import { Schema } from "effect";

export const ApiKeyCredentials = Schema.RedactedFromValue(
  ApiKeyCredentialsValue
);

export type ApiKeyCredentials = typeof ApiKeyCredentials.Type;
