import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall } from "../ast-utils.ts";

/** The Effect functions that take a `concurrency` option and run in order without it. */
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

function isConcurrencyKey(property: ESTree.Node): boolean {
  return (
    property.type === "Property" &&
    !property.computed &&
    ((property.key.type === "Identifier" &&
      property.key.name === "concurrency") ||
      (property.key.type === "Literal" && property.key.value === "concurrency"))
  );
}

export const effectRequiresConcurrencyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Require an explicit concurrency on Effect.all, Effect.forEach and similar functions, and allow "unbounded" only over a literal array or record.',
    },
    schema: [],
    messages: {
      missing:
        'This `Effect.{{name}}` call omits `concurrency`. Implicit sequential or unbounded defaults hide fan-out behavior. Fix: pass `{ concurrency: 1 }` for sequential work, a number to bound parallelism, or `{ concurrency: "unbounded" }` for a fixed literal collection.',
      unbounded:
        'This `Effect.{{name}}` call uses `"unbounded"` over a runtime-sized collection. Unbounded fan-out can exhaust connections or rate limits when input grows. Fix: pass a numeric `{ concurrency: N }` or `{ concurrency: 1 }`.',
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

        if (!concurrentFunctions.has(name) || !isEffectCall(node, name)) {
          return;
        }

        // Effect.all takes its options second. The others take them last, in both data-first and data-last form.
        const options =
          name === "all" ? node.arguments[1] : node.arguments.at(-1);

        // A variable or spread cannot prove that concurrency was chosen.
        const concurrency =
          options?.type === "ObjectExpression"
            ? options.properties.find(isConcurrencyKey)
            : undefined;

        if (concurrency?.type !== "Property") {
          context.report({ node, messageId: "missing", data: { name } });

          return;
        }

        if (
          concurrency.value.type === "Literal" &&
          concurrency.value.value === "unbounded" &&
          !isLiteralCollection(collectionOf(node, name))
        ) {
          context.report({
            node: concurrency,
            messageId: "unbounded",
            data: { name },
          });
        }
      },
    };
  },
});
