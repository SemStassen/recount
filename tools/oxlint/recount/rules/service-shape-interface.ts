import { defineRule } from "vite-plus/lint/plugins";

export const serviceShapeInterfaceRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Declare a service's shape as a named `<Service>Shape` interface, not inline.",
    },
    schema: [],
    messages: {
      inlineShape:
        "This `Context.Service` passes an inline object type literal for its shape. Inline shapes bloat class headers and cannot be referenced by name. Fix: declare `interface <Service>Shape { ... }` above the class and pass `Context.Service<Service, ServiceShape>()`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee, typeArguments } = node;

        if (
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          callee.object.name === "Context" &&
          callee.property.type === "Identifier" &&
          callee.property.name === "Service" &&
          typeArguments?.params[1]?.type === "TSTypeLiteral"
        ) {
          context.report({
            node: typeArguments.params[1],
            messageId: "inlineShape",
          });
        }
      },
    };
  },
});
