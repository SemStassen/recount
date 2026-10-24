import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-instanceof-passthrough-remap", () => {
  test("rejects mapError callbacks that hand an error back after an instanceof check", () => {
    const reports = reportsPerCase("no-instanceof-passthrough-remap", {
      allowed: [
        `Effect.mapError((cause) => new ScreenpipeError({ cause }));`,
        `Effect.mapError((cause) => (cause instanceof Error ? cause.message : String(cause)));`,
        `Effect.catchTag(["HttpClientError", "SchemaError"], (cause) => Effect.fail(new ScreenpipeError({ cause })));`,
        `Effect.catch((cause) => (cause instanceof AppError ? Effect.fail(cause) : Effect.die(cause)));`,
      ],
      rejected: [
        `Effect.mapError((cause) => cause instanceof ScreenpipeError ? cause : new ScreenpipeError({ cause }));`,
        `Effect.mapError((error) => (error instanceof AppError ? (error) : new AppError({ reason: "failed" })));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
