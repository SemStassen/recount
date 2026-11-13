import { Redacted } from "effect";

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
