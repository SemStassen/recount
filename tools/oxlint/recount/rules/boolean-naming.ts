import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const booleanName = /^(?:is|has|can|should|will|did|does)[A-Z]/u;

const comparisonOperators = new Set([
  "==",
  "!=",
  "===",
  "!==",
  "<",
  "<=",
  ">",
  ">=",
  "in",
  "instanceof",
]);

function isBooleanExpression(node: ESTree.Expression): boolean {
  if (node.type === "ParenthesizedExpression") {
    return isBooleanExpression(node.expression);
  }

  if (node.type === "Literal") {
    return node.value === true || node.value === false;
  }

  if (node.type === "UnaryExpression") {
    return node.operator === "!";
  }

  if (node.type === "BinaryExpression") {
    return comparisonOperators.has(node.operator);
  }

  if (node.type === "LogicalExpression") {
    return isBooleanExpression(node.left) && isBooleanExpression(node.right);
  }

  if (node.type === "ConditionalExpression") {
    return (
      isBooleanExpression(node.consequent) &&
      isBooleanExpression(node.alternate)
    );
  }

  return false;
}

export const booleanNamingRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require predicate prefixes for syntax-visible boolean bindings.",
    },
    schema: [],
    messages: {
      prefix:
        "Boolean binding '{{name}}' must start with is, has, can, should, will, did, or does followed by an uppercase letter.",
    },
  },
  createOnce(context) {
    function checkName(node: ESTree.Node): void {
      if (node.type === "Identifier" && !booleanName.test(node.name)) {
        context.report({
          node,
          messageId: "prefix",
          data: { name: node.name },
        });
      }
    }

    return {
      Identifier(node) {
        if (node.typeAnnotation?.typeAnnotation.type === "TSBooleanKeyword") {
          checkName(node);
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type === "Identifier" &&
          !node.id.typeAnnotation &&
          node.init !== null &&
          isBooleanExpression(node.init)
        ) {
          checkName(node.id);
        }
      },
      AssignmentPattern(node) {
        if (
          node.left.type === "Identifier" &&
          !node.left.typeAnnotation &&
          isBooleanExpression(node.right)
        ) {
          checkName(node.left);
        }
      },
    };
  },
});
