import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall } from "../ast-utils.ts";

/** Values that can never be an Error; variables and call results stay allowed. */
function isNeverError(node: ESTree.Node): boolean {
  if (node.type === "ParenthesizedExpression") {
    return isNeverError(node.expression);
  }

  return (
    node.type === "Literal" ||
    node.type === "TemplateLiteral" ||
    node.type === "ObjectExpression" ||
    node.type === "ArrayExpression" ||
    (node.type === "Identifier" && node.name === "undefined")
  );
}

export const effectDieRequiresErrorRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Pass an Error to Effect.die so the defect keeps a stack trace.",
    },
    schema: [],
    messages: {
      requiresError:
        "This `Effect.die` call passes a non-Error value. Non-Error defects lose stack traces and structured causes in telemetry. Fix: pass `new Error(message)`, with `{ cause }` when preserving an underlying failure.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!isEffectCall(node, "die")) {
          return;
        }

        const [defect] = node.arguments;

        if (defect === undefined || isNeverError(defect)) {
          context.report({ node, messageId: "requiresError" });
        }
      },
    };
  },
});
