import { HttpUrlFromString } from "@recount/kernel";
import { createEnv } from "@t3-oss/env-core";
import { Schema } from "effect";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_WEB_APP_URL: Schema.toStandardSchemaV1(HttpUrlFromString),
  },
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
