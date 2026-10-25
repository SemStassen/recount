import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-log-and-replace-error", () => {
  test("rejects logging an error and then mapping it away", () => {
    const reports = reportsPerCase("no-log-and-replace-error", {
      allowed: [
        `const run = effect.pipe(Effect.mapError(() => new BadRequest()));`,
        `const run = effect.pipe(Effect.tapError((error) => Effect.logWarning("read failed", error)), Effect.orElseSucceed(() => false));`,
        `const run = effect.pipe(Effect.mapError((error) => new ReadError({ cause: error })), Effect.tapError(Effect.logError));`,
      ],
      rejected: [
        `const run = effect.pipe(Effect.tapError((cause) => Effect.logError("storage failed.", cause)), Effect.mapError(() => new StoreError({ reason: "failed" })));`,
        `const run = Effect.tryPromise(call).pipe(Effect.tapError(Effect.logError), Effect.mapError(() => new FailedError({})));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
