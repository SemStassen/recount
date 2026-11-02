import { describe, it } from "@effect/vitest";
import { RuleTester } from "vite-plus/lint/plugins-dev";

// RuleTester groups cases with the runner's describe and it.
RuleTester.describe = (text, fn) => {
  describe(text, fn);
};

RuleTester.it = it;

/** Runs a rule in process. A case parses as TSX unless its filename says otherwise. */
export const ruleTester = new RuleTester({
  languageOptions: {
    sourceType: "module",
    env: { builtin: true },
    parserOptions: { lang: "tsx" },
  },
});
