import { Redacted } from "effect";

export const postgresServer = {
  user: "recount",
  password: Redacted.make("password"),
  templateDatabase: "recount_template",
} as const;

export const postgresUrl = (port: number, database: string) =>
  Redacted.make(
    `postgres://${postgresServer.user}:${Redacted.value(postgresServer.password)}@127.0.0.1:${port}/${database}`
  );
