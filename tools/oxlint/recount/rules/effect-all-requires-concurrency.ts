import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall } from "./effect-call.ts";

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

export const effectAllRequiresConcurrencyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Choose Effect.all concurrency explicitly instead of relying on its default.",
    },
    schema: [],
    messages: {
      requiresConcurrency:
        'Set an explicit concurrency option on Effect.all: a finite limit for bounded resources, or "unbounded" when parallel execution is safe.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (isEffectCall(node, "all") && !setsConcurrency(node.arguments[1])) {
          context.report({ node, messageId: "requiresConcurrency" });
        }
      },
    };
  },
});
