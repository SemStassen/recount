import { createEnv } from "@t3-oss/env-core";
import { Schema } from "effect";

const urlString = Schema.String.check(
  Schema.makeFilter((value) =>
    URL.canParse(value) ? true : "Expected a valid URL"
  )
);

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_BACKEND_URL: Schema.toStandardSchemaV1(urlString),
  },
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
