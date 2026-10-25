import { defineConfig } from "drizzle-kit";
import { Redacted } from "effect";

import { localDatabaseUrl } from "./src/local-database.ts";
import { migrationsTable } from "./src/migrations.ts";

const databaseUrl = Redacted.value(localDatabaseUrl);

export default defineConfig({
  out: "./migrations",
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  dbCredentials: {
    url: databaseUrl,
  },
  migrations: {
    table: migrationsTable,
    schema: "public",
  },
  breakpoints: true,
  verbose: true,
});
