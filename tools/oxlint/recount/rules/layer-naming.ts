import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

/** `Layer` functions whose result is not a Layer. */
const nonLayerResults = new Set([
  "build",
  "buildWithMemoMap",
  "buildWithScope",
  "isLayer",
  "launch",
  "makeMemoMap",
  "makeMemoMapUnsafe",
]);

function isLayerConstruction(node: ESTree.Node): boolean {
  if (
    node.type !== "CallExpression" ||
    node.callee.type !== "MemberExpression"
  ) {
    return false;
  }

  const { callee } = node;

  if (callee.computed || callee.property.type !== "Identifier") {
    return false;
  }

  if (callee.property.name === "pipe") {
    return isLayerConstruction(callee.object);
  }

  return (
    callee.object.type === "Identifier" &&
    callee.object.name === "Layer" &&
    !nonLayerResults.has(callee.property.name)
  );
}

export const layerNamingRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Name variables that hold a Layer in camelCase, ending in `Layer`.",
    },
    schema: [],
    messages: {
      suffix:
        "Name `{{name}}` `<token>[Implementation]Layer`; it holds a Layer.",
    },
  },
  createOnce(context) {
    return {
      VariableDeclarator(node) {
        if (
          node.id.type === "Identifier" &&
          node.init !== null &&
          !/^[a-z].*Layer$/u.test(node.id.name) &&
          isLayerConstruction(node.init)
        ) {
          context.report({
            node: node.id,
            messageId: "suffix",
            data: { name: node.id.name },
          });
        }
      },
    };
  },
});
