import { Redacted } from "effect";

/** The Docker PostgreSQL server that local development and the local database tools share. */
export const localDatabase = {
  scheme: "postgres",
  host: "127.0.0.1",
  port: 15_432,
  database: "recount",
  user: "recount",
  password: Redacted.make("password"),
  sslmode: "disable",
} as const;

export const localDatabaseUrl = Redacted.make(
  `${localDatabase.scheme}://${localDatabase.user}:${Redacted.value(localDatabase.password)}@${localDatabase.host}:${localDatabase.port}/${localDatabase.database}?sslmode=${localDatabase.sslmode}`
);

/**
 * Local development connects as this role, so row-level security applies as
 * in production. The local tools keep the superuser.
 */
export const localApplicationRole = {
  user: "application",
  password: Redacted.make("password"),
} as const;
