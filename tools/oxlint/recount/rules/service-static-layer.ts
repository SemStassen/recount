import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { memberPropertyName, withoutPipe } from "../ast-utils.ts";

const isContextService = (node: ESTree.Node | null) =>
  node?.type === "CallExpression" &&
  node.callee.type === "CallExpression" &&
  memberPropertyName(node.callee.callee, "Context") === "Service";

// `Layer.effect(Service, …)`, optionally followed by `.pipe(…)`.
const layerService = (node: ESTree.Node | null) => {
  const call = withoutPipe(node);

  const service = call?.type === "CallExpression" ? call.arguments[0] : null;

  return call?.type === "CallExpression" &&
    memberPropertyName(call.callee, "Layer") !== null &&
    service?.type === "Identifier"
    ? service.name
    : undefined;
};

export const serviceStaticLayerRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "A service declared in a file owns its layer as `static readonly layer`.",
    },
    schema: [],
    messages: {
      staticLayer:
        "Move this layer into `{{service}}` as `static readonly layer`, so callers write `{{service}}.layer`.",
    },
  },
  createOnce(context) {
    return {
      Program(program) {
        const statements = program.body.map((statement) =>
          statement.type === "ExportNamedDeclaration" ||
          statement.type === "ExportDefaultDeclaration"
            ? statement.declaration
            : statement
        );

        const services = new Set(
          statements.flatMap((statement) =>
            statement?.type === "ClassDeclaration" &&
            statement.id !== null &&
            isContextService(statement.superClass)
              ? [statement.id.name]
              : []
          )
        );

        for (const statement of statements) {
          if (statement?.type !== "VariableDeclaration") {
            continue;
          }

          for (const declarator of statement.declarations) {
            const service = layerService(declarator.init);

            if (service !== undefined && services.has(service)) {
              context.report({
                node: declarator,
                messageId: "staticLayer",
                data: { service },
              });
            }
          }
        }
      },
    };
  },
});
