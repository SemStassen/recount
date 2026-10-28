import { HttpUrlString } from "@recount/kernel";
import { createEnv } from "@t3-oss/env-core";
import { Schema } from "effect";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_BACKEND_URL: Schema.toStandardSchemaV1(HttpUrlString),
    VITE_UPLOADS_URL: Schema.toStandardSchemaV1(HttpUrlString),
    VITE_POSTHOG_KEY: Schema.toStandardSchemaV1(
      Schema.optional(Schema.NonEmptyString)
    ),
    VITE_POSTHOG_HOST: Schema.toStandardSchemaV1(
      Schema.optional(HttpUrlString)
    ),
  },
  // oxlint-disable-next-line recount/no-direct-env -- Vite selects the development or production env file.
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
