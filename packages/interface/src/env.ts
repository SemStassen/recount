import { createEnv } from "@t3-oss/env-core";
import * as Schema from "effect/Schema";

const urlString = Schema.String.check(
  Schema.makeFilter((value) =>
    URL.canParse(value) ? true : "Expected a valid URL"
  )
);

export const env = createEnv({
  server: {
    SERVER_URL: Schema.toStandardSchemaV1(urlString),
  },
  clientPrefix: "VITE_",
  client: {},
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
