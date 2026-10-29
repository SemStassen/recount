import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-map-error-passthrough", () => {
  test("rejects mapError callbacks that hand an error back", () => {
    const reports = reportsPerCase("no-map-error-passthrough", {
      allowed: [
        `Effect.mapError((cause) => new ScreenpipeError({ cause }));`,
        `Effect.mapError((cause) => (cause instanceof Error ? cause.message : String(cause)));`,
        `Effect.catchTag(["HttpClientError", "SchemaError"], (cause) => Effect.fail(new ScreenpipeError({ cause })));`,
        `Effect.catch((cause) => (cause instanceof AppError ? Effect.fail(cause) : Effect.die(cause)));`,
        `Effect.mapError((cause) => { const wrap = (error) => error; return new AppError({ cause: wrap(cause) }); });`,
        `Effect.mapError((error) => { if (isKnown(error)) { const error = new AppError(); return error; } return new AppError({ cause: error }); });`,
        `Effect.mapError((error) => { class Wrapped { unwrap() { return error; } } return new AppError({ cause: new Wrapped() }); });`,
      ],
      rejected: [
        `Effect.mapError((cause) => cause instanceof ScreenpipeError ? cause : new ScreenpipeError({ cause }));`,
        `Effect.mapError((error) => (error instanceof AppError ? (error) : new AppError({ reason: "failed" })));`,
        `Effect.mapError((error) => Predicate.isTagged(error, "AppError") ? error : new AppError({ cause: error }));`,
        `Effect.mapError((error) => { if (error._tag === "AppError") { return error; } return new AppError({ cause: error }); });`,
        `Effect.mapError(effect, function (error) { switch (error._tag) { case "AppError": return error; default: return new AppError({ cause: error }); } });`,
        `Stream.mapError((error) => isKnown(error) ? new AppError({ cause: error }) : error);`,
        `Effect.mapError((error) => { try { if (isKnown(error)) { return error; } return new AppError({ cause: error }); } finally { cleanup(); } });`,
        `Effect.mapError((error) => { for (const known of knownErrors) { if (error instanceof known) { return error; } } return new AppError({ cause: error }); });`,
        `Effect.mapError((error) => error ?? new AppError({ reason: "missing" }));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });
});
