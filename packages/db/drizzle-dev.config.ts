import { localApplicationHyperdriveUrl } from "@recount/deployment/local-database";
import { defineConfig } from "drizzle-kit";
import { Redacted } from "effect";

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
