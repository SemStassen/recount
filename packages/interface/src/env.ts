import { HttpUrlString } from "@recount/kernel";
import { createEnv } from "@t3-oss/env-core";
import { Schema } from "effect";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_BACKEND_URL: Schema.toStandardSchemaV1(HttpUrlString),
    VITE_POSTHOG_KEY: Schema.toStandardSchemaV1(Schema.NonEmptyString),
    VITE_POSTHOG_HOST: Schema.toStandardSchemaV1(HttpUrlString),
  },
  // oxlint-disable-next-line recount/no-direct-env -- Vite supplies browser configuration at build time; this is its validation boundary.
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
