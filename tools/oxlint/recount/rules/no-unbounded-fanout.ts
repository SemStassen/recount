import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall } from "../ast-utils.ts";

const concurrentFunctions = new Set([
  "all",
  "filter",
  "filterMapEffect",
  "forEach",
  "partition",
  "replicateEffect",
  "validate",
]);

function isLiteralCollection(node: ESTree.Node | undefined): boolean {
  if (node?.type === "ArrayExpression") {
    return node.elements.every((element) => element?.type !== "SpreadElement");
  }

  if (node?.type === "ObjectExpression") {
    return node.properties.every((property) => property.type === "Property");
  }

  return false;
}

/** The collection that a call runs over. It is undefined in the data-last form, where a pipe supplies it. */
function collectionOf(
  node: ESTree.CallExpression,
  name: string
): ESTree.Node | undefined {
  const [first] = node.arguments;

  if (name === "all") {
    return first;
  }

  if (node.arguments.length < 2) {
    return undefined;
  }

  if (
    first?.type === "ArrowFunctionExpression" ||
    first?.type === "FunctionExpression"
  ) {
    return undefined;
  }

  return first;
}

function isUnboundedProperty(property: ESTree.Node): boolean {
  if (property.type !== "Property" || property.computed) {
    return false;
  }

  const isConcurrencyKey =
    (property.key.type === "Identifier" &&
      property.key.name === "concurrency") ||
    (property.key.type === "Literal" && property.key.value === "concurrency");

  return (
    isConcurrencyKey &&
    property.value.type === "Literal" &&
    property.value.value === "unbounded"
  );
}

export const noUnboundedFanoutRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow `concurrency: "unbounded"` over a collection whose size is known only at runtime.',
    },
    schema: [],
    messages: {
      unbounded:
        'Effect.{{name}} runs over a collection whose size is known only at runtime, so "unbounded" can start one request for each item. Set a number, or leave the option out to run in order.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type !== "MemberExpression" ||
          node.callee.property.type !== "Identifier"
        ) {
          return;
        }

        const { name } = node.callee.property;

        if (
          !concurrentFunctions.has(name) ||
          !isEffectCall(node, name) ||
          isLiteralCollection(collectionOf(node, name))
        ) {
          return;
        }

        // Effect.all takes its options second. The others take them last, in both data-first and data-last form.
        const options =
          name === "all" ? node.arguments[1] : node.arguments.at(-1);

        if (options?.type !== "ObjectExpression") {
          return;
        }

        const unbounded = options.properties.find(isUnboundedProperty);

        if (unbounded !== undefined) {
          context.report({
            node: unbounded,
            messageId: "unbounded",
            data: { name },
          });
        }
      },
    };
  },
});
