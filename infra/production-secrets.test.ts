import { Cause, ConfigProvider, Effect, Exit } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { productionSecrets } from "./production-secrets.ts";

describe("production secret validation", () => {
  it.each([
    { BETTER_AUTH_SECRET: "short-secret", ENCRYPTION_KEY: "a".repeat(44) },
    {
      BETTER_AUTH_SECRET: "a".repeat(32),
      ENCRYPTION_KEY: "invalid-secret-value",
    },
    { BETTER_AUTH_SECRET: "a".repeat(32), ENCRYPTION_KEY: "YQ==" },
  ])("rejects invalid keys without exposing them", async (secrets) => {
    const result = await Effect.runPromiseExit(
      productionSecrets.pipe(
        Effect.provide(
          ConfigProvider.layer(ConfigProvider.fromEnvRecord(secrets))
        )
      )
    );

    expect(result._tag).toBe("Failure");

    expect(
      Exit.match(result, {
        onFailure: Cause.hasDies,
        onSuccess: () => false,
      })
    ).toBe(true);

    expect(String(result)).not.toContain(secrets.BETTER_AUTH_SECRET);
    expect(String(result)).not.toContain(secrets.ENCRYPTION_KEY);
  });
});
