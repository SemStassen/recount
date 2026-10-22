import { describe, expect, test } from "vite-plus/test";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-instanceof-passthrough-remap", () => {
  test("rejects mapError callbacks that hand an error back after an instanceof check", () => {
    expect(
      reportsPerCase("no-instanceof-passthrough-remap", [
        `Effect.mapError((cause) => new ScreenpipeError({ cause }));`,
        `Effect.mapError((cause) => (cause instanceof Error ? cause.message : String(cause)));`,
        `Effect.catchTag(["HttpClientError", "SchemaError"], (cause) => Effect.fail(new ScreenpipeError({ cause })));`,
        `Effect.catch((cause) => (cause instanceof AppError ? Effect.fail(cause) : Effect.die(cause)));`,
      ])
    ).toStrictEqual([0, 0, 0, 0]);
    expect(
      reportsPerCase("no-instanceof-passthrough-remap", [
        `Effect.mapError((cause) => cause instanceof ScreenpipeError ? cause : new ScreenpipeError({ cause }));`,
        `Effect.mapError((error) => (error instanceof AppError ? (error) : new AppError({ reason: "failed" })));`,
        `Stream.mapError((error) => { return error instanceof AppError ? error : new AppError({ error }); });`,
        `Effect.mapError(function (error) {
          if (error instanceof AppError) {
            return error;
          }
          return new AppError({ error });
        });`,
      ])
    ).toStrictEqual([1, 1, 1, 1]);
  }, 20_000);
});
