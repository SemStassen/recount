import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const isMember = (node: ESTree.Node, object: string, property: string) =>
  node.type === "MemberExpression" &&
  !node.computed &&
  node.object.type === "Identifier" &&
  node.object.name === object &&
  node.property.type === "Identifier" &&
  node.property.name === property;

// `Effect.gen(…)`, optionally followed by `.pipe(…)`.
const effectGen = (node: ESTree.Node | undefined) => {
  const call =
    node?.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.type === "Identifier" &&
    node.callee.property.name === "pipe"
      ? node.callee.object
      : node;

  return call?.type === "CallExpression" &&
    isMember(call.callee, "Effect", "gen")
    ? call
    : undefined;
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
        "Return `{{service}}.of({...})` with the members written inline, so their parameters take types from the shape.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const [service, effect] = node.arguments;

        if (
          !isMember(node.callee, "Layer", "effect") ||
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

        // The service is the generator's final return, written at its top level.
        for (const statement of generator.body.body) {
          if (statement.type !== "ReturnStatement") {
            continue;
          }

          const value = statement.argument;

          if (
            value?.type === "CallExpression" &&
            isMember(value.callee, service.name, "of")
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
