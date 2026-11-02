import { describe } from "@effect/vitest";

import { noMapErrorPassthroughRule } from "../rules/no-map-error-passthrough.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-map-error-passthrough", () => {
  describe("rejects mapError callbacks that hand an error back", () => {
    ruleTester.run("no-map-error-passthrough", noMapErrorPassthroughRule, {
      valid: [
        `Effect.mapError((cause) => new ScreenpipeError({ cause }));`,
        `Effect.mapError((cause) => (cause instanceof Error ? cause.message : String(cause)));`,
        `Effect.catchTag(["HttpClientError", "SchemaError"], (cause) => Effect.fail(new ScreenpipeError({ cause })));`,
        `Effect.catch((cause) => (cause instanceof AppError ? Effect.fail(cause) : Effect.die(cause)));`,
        `Effect.mapError((cause) => { const wrap = (error) => error; return new AppError({ cause: wrap(cause) }); });`,
        `Effect.mapError((error) => { if (isKnown(error)) { const error = new AppError(); return error; } return new AppError({ cause: error }); });`,
        `Effect.mapError((error) => { class Wrapped { unwrap() { return error; } } return new AppError({ cause: new Wrapped() }); });`,
      ],
      invalid: [
        {
          code: `Effect.mapError((cause) => cause instanceof ScreenpipeError ? cause : new ScreenpipeError({ cause }));`,
          errors: 1,
        },
        {
          code: `Effect.mapError((error) => (error instanceof AppError ? (error) : new AppError({ reason: "failed" })));`,
          errors: 1,
        },
        {
          code: `Effect.mapError((error) => Predicate.isTagged(error, "AppError") ? error : new AppError({ cause: error }));`,
          errors: 1,
        },
        {
          code: `Effect.mapError((error) => { if (error._tag === "AppError") { return error; } return new AppError({ cause: error }); });`,
          errors: 1,
        },
        {
          code: `Effect.mapError(effect, function (error) { switch (error._tag) { case "AppError": return error; default: return new AppError({ cause: error }); } });`,
          errors: 1,
        },
        {
          code: `Stream.mapError((error) => isKnown(error) ? new AppError({ cause: error }) : error);`,
          errors: 1,
        },
        {
          code: `Effect.mapError((error) => { try { if (isKnown(error)) { return error; } return new AppError({ cause: error }); } finally { cleanup(); } });`,
          errors: 1,
        },
        {
          code: `Effect.mapError((error) => { for (const known of knownErrors) { if (error instanceof known) { return error; } } return new AppError({ cause: error }); });`,
          errors: 1,
        },
        {
          code: `Effect.mapError((error) => error ?? new AppError({ reason: "missing" }));`,
          errors: 1,
        },
      ],
    });
  });
});
