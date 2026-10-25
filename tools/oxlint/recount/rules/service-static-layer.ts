import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const isMember = (
  node: ESTree.Node,
  object: string | undefined,
  property: string
) =>
  node.type === "MemberExpression" &&
  !node.computed &&
  (object === undefined ||
    (node.object.type === "Identifier" && node.object.name === object)) &&
  node.property.type === "Identifier" &&
  node.property.name === property;

const isContextService = (node: ESTree.Node | null) =>
  node?.type === "CallExpression" &&
  node.callee.type === "CallExpression" &&
  isMember(node.callee.callee, "Context", "Service");

// `Layer.effect(Service, …)`, optionally followed by `.pipe(…)`.
const layerService = (node: ESTree.Node | null) => {
  const call =
    node?.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    isMember(node.callee, undefined, "pipe")
      ? node.callee.object
      : node;

  const service = call?.type === "CallExpression" ? call.arguments[0] : null;

  return call?.type === "CallExpression" &&
    call.callee.type === "MemberExpression" &&
    call.callee.object.type === "Identifier" &&
    call.callee.object.name === "Layer" &&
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
