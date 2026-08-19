import { defineConfig } from "drizzle-kit";

const databaseUrl = process.env.DATABASE_URL;

if (databaseUrl === undefined) {
  throw new Error("DATABASE_URL is required for Drizzle database commands.");
}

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
