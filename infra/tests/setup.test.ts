import * as BunServices from "@effect/platform-bun/BunServices";
import { ConfigProvider, Effect, FileSystem } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { productionSecrets } from "../production-secrets.ts";
import { createProductionSecrets } from "../setup.ts";

describe("production secret setup", () => {
  it("creates private valid keys without overwriting an existing installation", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const directory = yield* fs.makeTempDirectoryScoped();
        const path = `${directory}/.env.production.local`;
        yield* createProductionSecrets(path);
        const contents = yield* fs.readFileString(path);
        const stat = yield* fs.stat(path);
        expect(stat.mode % 0o1000).toBe(0o600);
        const provider = yield* ConfigProvider.fromDotEnv({ path });
        yield* productionSecrets.pipe(
          Effect.provide(ConfigProvider.layer(provider))
        );
        const second = yield* createProductionSecrets(path).pipe(Effect.exit);
        expect(second._tag).toBe("Failure");
        expect(yield* fs.readFileString(path)).toBe(contents);
      }).pipe(Effect.scoped, Effect.provide(BunServices.layer))
    );
  });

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
    expect(String(result)).not.toContain(secrets.BETTER_AUTH_SECRET);
    expect(String(result)).not.toContain(secrets.ENCRYPTION_KEY);
  });
});
