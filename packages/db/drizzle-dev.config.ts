import { defineConfig } from "drizzle-kit";
import { Redacted } from "effect";

import { localApplicationHyperdriveUrl } from "../../deployment/local-database.ts";

const databaseUrl = Redacted.value(localApplicationHyperdriveUrl);

export default defineConfig({
  out: "./migrations",
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  dbCredentials: {
    url: databaseUrl,
  },
  migrations: {
    table: "__drizzle_migrations__",
    schema: "public",
  },
  breakpoints: true,
  verbose: true,
});
