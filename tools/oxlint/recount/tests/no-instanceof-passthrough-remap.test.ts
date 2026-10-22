import { describe, expect, test } from "vite-plus/test";

import { lintWithRule } from "./lint-fixture.ts";

describe("no-instanceof-passthrough-remap", () => {
  test("rejects mapError callbacks that hand an error back after an instanceof check", () => {
    expect(
      lintWithRule("no-instanceof-passthrough-remap", {
        valid: `
        Effect.mapError((cause) => new ScreenpipeError({ cause }));
        Effect.mapError((cause) => (cause instanceof Error ? cause.message : String(cause)));
        Effect.catchTag(["HttpClientError", "SchemaError"], (cause) => Effect.fail(new ScreenpipeError({ cause })));
        Effect.catch((cause) => (cause instanceof AppError ? Effect.fail(cause) : Effect.die(cause)));
      `,
        invalid: `
        Effect.mapError((cause) => cause instanceof ScreenpipeError ? cause : new ScreenpipeError({ cause }));
        Effect.mapError((error) => (error instanceof AppError ? (error) : new AppError({ reason: "failed" })));
        Stream.mapError((error) => { return error instanceof AppError ? error : new AppError({ error }); });
        Effect.mapError(function (error) {
          if (error instanceof AppError) {
            return error;
          }
          return new AppError({ error });
        });
      `,
      })
    ).toStrictEqual({ valid: 0, invalid: 4 });
  }, 20_000);
});
