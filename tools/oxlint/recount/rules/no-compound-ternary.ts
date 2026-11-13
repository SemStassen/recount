import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const isJsx = (node: ESTree.Node): boolean => {
  if (node.type === "ParenthesizedExpression") {
    return isJsx(node.expression);
  }

  return node.type === "JSXElement" || node.type === "JSXFragment";
};

// JSX has no statements, so a ternary written directly in markup stays.
const isInMarkup = (node: ESTree.Node): boolean => {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (current.type === "JSXExpressionContainer") {
      return true;
    }

    if (
      current.type === "ArrowFunctionExpression" ||
      current.type === "FunctionExpression" ||
      current.type === "FunctionDeclaration"
    ) {
      return false;
    }
  }

  return false;
};

export const noCompoundTernaryRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Use an if statement when a ternary's condition joins checks with && or ||.",
    },
    schema: [],
    messages: {
      compound:
        "This condition joins checks with `&&` or `||`. Write an `if` with an early return, and keep ternaries for a short choice between two values.",
    },
  },
  createOnce(context) {
    return {
      ConditionalExpression(node) {
        if (
          node.test.type !== "LogicalExpression" ||
          node.test.operator === "??" ||
          isJsx(node.consequent) ||
          isJsx(node.alternate) ||
          isInMarkup(node)
        ) {
          return;
        }

        context.report({ node: node.test, messageId: "compound" });
      },
    };
  },
});
