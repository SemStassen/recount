import { defineConfig } from "drizzle-kit";
import { Effect, Redacted } from "effect";

import { localDatabaseUrl } from "../../deployment/local-database.ts";

const databaseUrl = Redacted.value(Effect.runSync(localDatabaseUrl));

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
