import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectModuleCall } from "../ast-utils.ts";

function enclosingYieldedLoop(node: ESTree.CallExpression): ESTree.Node | null {
  let isYielded = false;
  let current: ESTree.Node | null = node.parent;

  while (current !== null) {
    if (
      current.type === "FunctionExpression" ||
      current.type === "FunctionDeclaration" ||
      current.type === "ArrowFunctionExpression"
    ) {
      return null;
    }

    if (current.type === "YieldExpression") {
      isYielded = true;
    }

    if (
      isYielded &&
      (current.type === "WhileStatement" ||
        current.type === "DoWhileStatement" ||
        current.type === "ForStatement" ||
        current.type === "ForOfStatement" ||
        current.type === "ForInStatement")
    ) {
      return current;
    }

    current = current.parent;
  }

  return null;
}

export const noSleepInLoopRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Use Effect.retry or Effect.repeat with a Schedule instead of yielding Effect.sleep inside a loop.",
    },
    schema: [],
    messages: {
      sleepInLoop:
        "This loop yields `Effect.sleep` by hand. A manual sleep loop hides backoff, retry bounds and cancellation policy. Fix: express the repetition with `Effect.retry` or `Effect.repeat` and a `Schedule`.",
    },
  },
  createOnce(context) {
    const getScope = (node: ESTree.Node) => context.sourceCode.getScope(node);

    return {
      CallExpression(node) {
        if (!isEffectModuleCall(node, "sleep", getScope(node), getScope)) {
          return;
        }

        const loop = enclosingYieldedLoop(node);

        if (loop !== null) {
          context.report({ node: loop, messageId: "sleepInLoop" });
        }
      },
    };
  },
});
