import { ConfigProvider, Effect, Redacted } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { localDatabaseOrigin, localDatabaseUrl } from "./local-database.ts";

const resolveOrigin = (connectionString: string) =>
  Effect.runSync(
    localDatabaseOrigin.pipe(
      Effect.provide(
        ConfigProvider.layer(
          ConfigProvider.fromEnvRecord({ DATABASE_URL: connectionString })
        )
      )
    )
  );

describe("local PostgreSQL origin", () => {
  it("uses the published Docker port and retains redacted credentials", () => {
    const origin = resolveOrigin(
      "postgres://recount:p%40ssword@localhost:15432/recount"
    );

    expect({ ...origin, password: undefined }).toStrictEqual({
      scheme: "postgres",
      host: "localhost",
      port: 15_432,
      database: "recount",
      user: "recount",
      password: undefined,
      sslmode: "disable",
    });
    expect(Redacted.isRedacted(origin.password)).toBe(true);
    expect(Redacted.value(origin.password)).toBe("p@ssword");
  });

  it("supports an explicit TLS-disabled loopback URL", () => {
    const origin = resolveOrigin(
      "postgresql://recount:password@127.0.0.1/recount?sslmode=disable"
    );

    expect(origin.host).toBe("127.0.0.1");
    expect(origin.port).toBe(5432);
  });

  it.each([
    "postgres://recount:secret@remote.example/recount",
    "mysql://recount:secret@localhost/recount",
    "postgres://recount:secret@localhost/",
    "postgres://recount:secret@localhost/recount?sslmode=require",
    "postgres://recount:secret@localhost/recount?host=remote.example",
    "postgres://recount:secret@localhost/recount?ssl=true",
    "postgres://recount:secret@localhost/recount?sslmode=disable&sslmode=require",
  ])("rejects invalid local origins without exposing credentials", (url) => {
    expect(() => resolveOrigin(url)).toThrow("Local DATABASE_URL must specify");
    expect(() =>
      Effect.runSync(
        localDatabaseUrl.pipe(
          Effect.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnvRecord({ DATABASE_URL: url })
            )
          )
        )
      )
    ).toThrow("Local DATABASE_URL must specify");

    const result = Effect.runSync(
      localDatabaseOrigin.pipe(
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnvRecord({ DATABASE_URL: url })
          )
        ),
        Effect.exit
      )
    );

    expect(String(result)).not.toContain("secret");
  });
});
