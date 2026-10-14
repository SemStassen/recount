import type * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect, Redacted, Schema } from "effect";

export const localDatabaseUrl = Effect.gen(function* () {
  const connectionString = yield* Config.schema(
    Schema.Redacted(Schema.NonEmptyString),
    "DATABASE_URL"
  );

  const url = URL.parse(Redacted.value(connectionString));

  if (
    !url ||
    (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !url.username ||
    !url.password ||
    url.pathname.length < 2 ||
    (url.searchParams.has("sslmode") &&
      url.searchParams.get("sslmode") !== "disable") ||
    [...url.searchParams.keys()].some((key) => key !== "sslmode") ||
    url.searchParams.size > 1
  ) {
    return yield* Effect.die(
      new Error(
        "Local DATABASE_URL must specify a loopback PostgreSQL database with credentials and TLS disabled."
      )
    );
  }

  return connectionString;
});

export const localDatabaseOrigin = Effect.gen(function* () {
  const connectionString = yield* localDatabaseUrl;
  const url = new URL(Redacted.value(connectionString));

  const origin: Cloudflare.Hyperdrive.DevOrigin = {
    scheme: "postgres",
    host: url.hostname === "[::1]" ? "::1" : url.hostname,
    port: url.port ? Number(url.port) : 5432,
    database: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username),
    password: Redacted.make(decodeURIComponent(url.password)),
    sslmode: "disable",
  };

  return origin;
});
