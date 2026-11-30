import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { memberPropertyName, withoutPipe } from "../ast-utils.ts";

const isContextService = (node: ESTree.Node | null) =>
  node?.type === "CallExpression" &&
  node.callee.type === "CallExpression" &&
  memberPropertyName(node.callee.callee, "Context") === "Service";

// `Layer.effect(Service, …)`, optionally followed by `.pipe(…)`.
const layerService = (node: ESTree.Node | null): string | undefined => {
  const call = withoutPipe(node);

  if (
    call?.type !== "CallExpression" ||
    memberPropertyName(call.callee, "Layer") === null
  ) {
    return undefined;
  }

  const [service] = call.arguments;

  if (service?.type !== "Identifier") {
    return undefined;
  }

  return service.name;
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
        "This module exports a separate layer constant for `{{service}}` declared in the same file. Separate bindings split the service from its default layer. Fix: move it onto `{{service}}` as `static readonly layer`, so callers write `{{service}}.layer`.",
    },
  },
  createOnce(context) {
    return {
      Program(program) {
        const statements = program.body.map((statement) => {
          if (
            statement.type === "ExportNamedDeclaration" ||
            statement.type === "ExportDefaultDeclaration"
          ) {
            return statement.declaration;
          }

          return statement;
        });

        const services = new Set(
          statements.flatMap((statement) => {
            if (
              statement?.type === "ClassDeclaration" &&
              statement.id !== null &&
              isContextService(statement.superClass)
            ) {
              return [statement.id.name];
            }

            return [];
          })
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
