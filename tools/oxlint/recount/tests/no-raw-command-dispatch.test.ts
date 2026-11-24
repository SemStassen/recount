import { describe } from "@effect/vitest";

import { noRawCommandDispatchRule } from "../rules/no-raw-command-dispatch.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-raw-command-dispatch", () => {
  ruleTester.run(
    "rejects the raw dispatch outside the push handler",
    noRawCommandDispatchRule,
    {
      valid: [
        `commandDispatcher.withTransaction(ApplyImportCommand, (dispatch) => dispatch(command));`,
      ],
      invalid: [
        { code: `commandDispatcher.dispatch(command);`, errors: 1 },
        { code: `const { dispatch } = commandDispatcher;`, errors: 1 },
        {
          code: `function* run() { const dispatcher = yield* CommandDispatcher; yield* dispatcher.dispatch(command); }`,
          errors: 1,
        },
        {
          code: `function* run() { const { dispatch } = yield* CommandDispatcher; yield* dispatch(command); }`,
          errors: 1,
        },
      ],
    }
  );
});
