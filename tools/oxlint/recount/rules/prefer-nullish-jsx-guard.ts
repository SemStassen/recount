import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function unwrap(node: ESTree.Expression): ESTree.Expression {
  return node.type === "ParenthesizedExpression"
    ? unwrap(node.expression)
    : node;
}

function isUndefined(node: ESTree.Node): boolean {
  return node.type === "Identifier" && node.name === "undefined";
}

function isNull(node: ESTree.Node): boolean {
  return node.type === "Literal" && node.value === null;
}

function isJsx(expression: ESTree.Expression): boolean {
  const node = unwrap(expression);

  return node.type === "JSXElement" || node.type === "JSXFragment";
}

export const preferNullishJsxGuardRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description: "Use != null or == null for optional JSX content guards.",
    },
    schema: [],
    messages: {
      nullish:
        "Use `value != null` (or `value == null`) to guard optional JSX content, so the guard covers both null and undefined.",
    },
  },
  createOnce(context) {
    function checkGuard(expression: ESTree.Expression): void {
      const node = unwrap(expression);

      if (
        node.type === "LogicalExpression" &&
        (node.operator === "&&" || node.operator === "||")
      ) {
        checkGuard(node.left);
        checkGuard(node.right);

        return;
      }

      if (node.type !== "BinaryExpression") {
        return;
      }

      const checksUndefined = isUndefined(node.left) || isUndefined(node.right);
      const checksNull = isNull(node.left) || isNull(node.right);

      if (
        ((node.operator === "!==" || node.operator === "===") &&
          (checksUndefined || checksNull)) ||
        ((node.operator === "!=" || node.operator === "==") && checksUndefined)
      ) {
        context.report({ node, messageId: "nullish" });
      }
    }

    return {
      LogicalExpression(node) {
        if (node.operator === "&&" && isJsx(node.right)) {
          checkGuard(node.left);
        }
      },
      ConditionalExpression(node) {
        if (isJsx(node.consequent) || isJsx(node.alternate)) {
          checkGuard(node.test);
        }
      },
    };
  },
});
