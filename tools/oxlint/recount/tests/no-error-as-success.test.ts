import { describe } from "@effect/vitest";

import { noErrorAsSuccessRule } from "../rules/no-error-as-success.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-error-as-success", () => {
  describe("rejects a catch that returns its error as a success", () => {
    ruleTester.run("no-error-as-success", noErrorAsSuccessRule, {
      valid: [
        `run.pipe(Effect.catch((error) => Effect.fail(new AppError({ cause: error }))));`,
        `run.pipe(Effect.catchTag("Busy", () => Effect.succeed(false)));`,
        `run.pipe(Effect.catchIf(isBusy, (error) => Effect.succeed(error.reason)));`,
        `promise.catch((error) => Effect.succeed(error));`,
      ],
      invalid: [
        {
          code: `run.pipe(Effect.catchIf(isBlockFailure, (error) => Effect.succeed(error)));`,
          errors: 1,
        },
        {
          code: `run.pipe(Effect.catch((error) => {\n  return Effect.succeed(error);\n}));`,
          errors: 1,
        },
        {
          code: `run.pipe(Effect.catchTags({ Busy: (error) => Effect.succeed(error) }));`,
          errors: 1,
        },
      ],
    });
  });
});
