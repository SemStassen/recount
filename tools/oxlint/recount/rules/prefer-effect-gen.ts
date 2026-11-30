import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function isInlineFunction(node: ESTree.Node): boolean {
  return (
    node.type === "ArrowFunctionExpression" ||
    node.type === "FunctionExpression"
  );
}

/** Success-channel steps a generator expresses as plain statements; error-channel operators have no generator form. */
const successSteps = new Set([
  "andThen",
  "filterOrElse",
  "filterOrFail",
  "flatMap",
  "map",
  "tap",
]);

function isLogicStep(node: ESTree.Node): boolean {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.object.type === "Identifier" &&
    node.callee.object.name === "Effect" &&
    node.callee.property.type === "Identifier" &&
    successSteps.has(node.callee.property.name) &&
    node.arguments.some(isInlineFunction)
  );
}

export const preferEffectGenRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Write Effect logic with more than one inline step as Effect.gen or Effect.fn instead of a pipe.",
    },
    schema: [],
    messages: {
      generator:
        "This pipe chains {{count}} Effect steps with inline callbacks. Long callback pipes obscure control flow and intermediate bindings. Fix: write the body with `Effect.gen` or `Effect.fn`, and keep pipes for short operators like `Effect.orDie` or `Effect.withSpan`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type !== "MemberExpression" ||
          node.callee.computed ||
          node.callee.property.type !== "Identifier" ||
          node.callee.property.name !== "pipe"
        ) {
          return;
        }

        const count = node.arguments.filter(isLogicStep).length;

        if (count >= 2) {
          context.report({
            node,
            messageId: "generator",
            data: { count: String(count) },
          });
        }
      },
    };
  },
});
