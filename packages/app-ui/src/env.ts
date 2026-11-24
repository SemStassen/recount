import { HttpUrlString } from "@recount/kernel";
import { DesktopVersion } from "@recount/protocol/rpc/desktop-version";
import { createEnv } from "@t3-oss/env-core";
import { Schema } from "effect";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_BACKEND_URL: Schema.toStandardSchemaV1(HttpUrlString),
    // The desktop build sets it from its package version; a browser build leaves it unset.
    VITE_DESKTOP_VERSION: Schema.toStandardSchemaV1(
      Schema.optional(DesktopVersion)
    ),
    VITE_POSTHOG_KEY: Schema.toStandardSchemaV1(
      Schema.optional(Schema.NonEmptyString)
    ),
    VITE_POSTHOG_HOST: Schema.toStandardSchemaV1(
      Schema.optional(HttpUrlString)
    ),
  },
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
