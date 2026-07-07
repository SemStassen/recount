import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle",
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "NO_DATABASE_URL_SET",
  },
  migrations: {
    table: "__drizzle_migrations__",
    schema: "public",
  },
  breakpoints: true,
  verbose: true,
});
