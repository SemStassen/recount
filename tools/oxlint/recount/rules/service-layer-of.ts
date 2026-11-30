import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall, memberPropertyName, withoutPipe } from "../ast-utils.ts";

// `Effect.gen(…)`, optionally followed by `.pipe(…)`.
const effectGen = (
  node: ESTree.Node | undefined
): ESTree.CallExpression | undefined => {
  const call = withoutPipe(node);

  if (call?.type === "CallExpression" && isEffectCall(call, "gen")) {
    return call;
  }

  return undefined;
};

export const serviceLayerOfRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "A service layer returns `Service.of({...})`, so its members take their types from the shape.",
    },
    schema: [],
    messages: {
      serviceOf:
        "This `Layer.effect` generator returns a raw value instead of `{{service}}.of({...})`. Returning without `.of` loses contextual parameter typing from the service shape. Fix: return `{{service}}.of({ ... })` with inline members.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const [service, effect] = node.arguments;

        if (
          memberPropertyName(node.callee, "Layer") !== "effect" ||
          service?.type !== "Identifier"
        ) {
          return;
        }

        const generator = effectGen(effect)?.arguments.at(-1);

        if (
          generator?.type !== "FunctionExpression" ||
          !generator.generator ||
          generator.body === null
        ) {
          return;
        }

        // The service is the final return of the generator, at its top level.
        for (const statement of generator.body.body) {
          if (statement.type !== "ReturnStatement") {
            continue;
          }

          const value = statement.argument;

          if (
            value?.type === "CallExpression" &&
            memberPropertyName(value.callee, service.name) === "of"
          ) {
            continue;
          }

          context.report({
            node: statement,
            messageId: "serviceOf",
            data: { service: service.name },
          });
        }
      },
    };
  },
});
