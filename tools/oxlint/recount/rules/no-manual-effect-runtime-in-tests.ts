import { defineRule } from "vite-plus/lint/plugins";

import { isEffectCall } from "../ast-utils.ts";

const runners = new Set([
  "runPromise",
  "runPromiseExit",
  "runSync",
  "runSyncExit",
  "runFork",
]);

export const noManualEffectRuntimeInTestsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Run Effects in tests through @effect/vitest instead of running them by hand.",
    },
    schema: [],
    messages: {
      manualRunner:
        "This test runs an Effect with a manual runtime runner. Manual runners bypass `TestClock`, scoped finalizers and test services. Fix: use `it.effect(() => ...)` or `it.layer(layer)(...)` from `@effect/vitest`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if ([...runners].some((runner) => isEffectCall(node, runner))) {
          context.report({ node, messageId: "manualRunner" });
        }
      },
    };
  },
});
