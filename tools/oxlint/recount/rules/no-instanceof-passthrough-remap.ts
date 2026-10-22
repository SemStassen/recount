import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function unwrap(node: ESTree.Node): ESTree.Node {
  return node.type === "ParenthesizedExpression"
    ? unwrap(node.expression)
    : node;
}

function isParameter(node: ESTree.Node, name: string): boolean {
  const unwrapped = unwrap(node);

  return unwrapped.type === "Identifier" && unwrapped.name === name;
}

export const noInstanceofPassthroughRemapRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Remap only the errors that need it instead of passing errors through with instanceof.",
    },
    schema: [],
    messages: {
      passthrough:
        "Remap only the errors that need it: catchTag the foreign tags, use timeoutOrElse for timeouts, or mapError before the already-mapped errors join.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;
        const [mapper] = node.arguments;

        if (
          callee.type !== "MemberExpression" ||
          callee.computed ||
          callee.property.type !== "Identifier" ||
          callee.property.name !== "mapError" ||
          mapper?.type !== "ArrowFunctionExpression"
        ) {
          return;
        }

        const [parameter] = mapper.params;
        const body = unwrap(mapper.body);

        // `(e) => e instanceof X ? e : new Y(…)` hands some errors back unchanged.
        if (
          parameter?.type === "Identifier" &&
          body.type === "ConditionalExpression" &&
          isParameter(body.consequent, parameter.name)
        ) {
          const test = unwrap(body.test);

          if (
            test.type === "BinaryExpression" &&
            test.operator === "instanceof" &&
            isParameter(test.left, parameter.name)
          ) {
            context.report({ node: mapper, messageId: "passthrough" });
          }
        }
      },
    };
  },
});
