import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-error-as-success", () => {
  test("rejects a catch that returns its error as a success", () => {
    const reports = reportsPerCase("no-error-as-success", {
      allowed: [
        `run.pipe(Effect.catch((error) => Effect.fail(new AppError({ cause: error }))));`,
        `run.pipe(Effect.catchTag("Busy", () => Effect.succeed(false)));`,
        `run.pipe(Effect.catchIf(isBusy, (error) => Effect.succeed(error.reason)));`,
        `promise.catch((error) => Effect.succeed(error));`,
      ],
      rejected: [
        `run.pipe(Effect.catchIf(isBlockFailure, (error) => Effect.succeed(error)));`,
        `run.pipe(Effect.catch((error) => {\n  return Effect.succeed(error);\n}));`,
        `run.pipe(Effect.catchTags({ Busy: (error) => Effect.succeed(error) }));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1]);
  });
});
