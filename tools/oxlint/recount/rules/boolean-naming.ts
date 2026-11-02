import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const booleanName = /^(?:is|has|can|should|will|did|does)[A-Z]/u;

function preservesPropertyName(node: ESTree.Node): boolean {
  if (node.type !== "Identifier") {
    return false;
  }

  const property =
    node.parent.type === "AssignmentPattern" ? node.parent.parent : node.parent;

  if (
    property.type !== "Property" ||
    property.parent.type !== "ObjectPattern"
  ) {
    return false;
  }

  // Destructuring can retain an external API's name, including native props.
  return (
    (!property.computed &&
      property.key.type === "Identifier" &&
      property.key.name === node.name) ||
    (property.key.type === "Literal" && property.key.value === node.name)
  );
}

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
      if (
        node.type === "Identifier" &&
        !booleanName.test(node.name) &&
        !preservesPropertyName(node)
      ) {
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
          (node.id.typeAnnotation ?? null) === null &&
          node.init !== null &&
          isBooleanExpression(node.init)
        ) {
          checkName(node.id);
        }
      },
      AssignmentPattern(node) {
        if (
          node.left.type === "Identifier" &&
          (node.left.typeAnnotation ?? null) === null &&
          isBooleanExpression(node.right)
        ) {
          checkName(node.left);
        }
      },
    };
  },
});
