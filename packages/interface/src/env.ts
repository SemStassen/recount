import { createEnv } from "@t3-oss/env-core";
import { pipe, Record, Schema } from "effect";

import { ClientConfig } from "./client-config.ts";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: pipe(
    ClientConfig.fields,
    Record.map((schema) => Schema.toStandardSchemaV1(schema))
  ),
  // oxlint-disable-next-line recount/no-direct-env -- Vite supplies browser configuration at build time; this is its validation boundary.
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
