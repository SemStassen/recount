import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall } from "../ast-utils.ts";

function setsConcurrency(options: ESTree.Node | undefined): boolean {
  // A variable or spread cannot prove that concurrency was configured.
  return (
    options?.type === "ObjectExpression" &&
    options.properties.some(
      (property) =>
        property.type === "Property" &&
        !property.computed &&
        ((property.key.type === "Identifier" &&
          property.key.name === "concurrency") ||
          (property.key.type === "Literal" &&
            property.key.value === "concurrency"))
    )
  );
}

// The Effect functions that take a `concurrency` option and run sequentially without it.
const concurrentFunctions = [
  "all",
  "filter",
  "filterMapEffect",
  "forEach",
  "partition",
  "replicateEffect",
  "validate",
];

export const effectRequiresConcurrencyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Choose the concurrency of Effect.all, Effect.forEach and similar functions explicitly instead of relying on their default.",
    },
    schema: [],
    messages: {
      requiresConcurrency:
        'Set an explicit concurrency option on Effect.{{name}}: 1 for sequential work, a finite limit for bounded resources, or "unbounded" when parallel execution is safe.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const name = concurrentFunctions.find((candidate) =>
          isEffectCall(node, candidate)
        );

        if (name === undefined) {
          return;
        }

        // Effect.all takes its options second. The others take them last, in both data-first and data-last form.
        const options =
          name === "all" ? node.arguments[1] : node.arguments.at(-1);

        if (!setsConcurrency(options)) {
          context.report({
            node,
            messageId: "requiresConcurrency",
            data: { name },
          });
        }
      },
    };
  },
});
