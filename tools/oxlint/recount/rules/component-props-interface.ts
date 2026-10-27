import { defineRule } from "vite-plus/lint/plugins";

export const componentPropsInterfaceRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Declare a component's props as a named `<Component>Props` interface, not inline.",
    },
    schema: [],
    messages: {
      inlineProps:
        "Declare these props as `interface <Component>Props { ... }` above the component.",
    },
  },
  createOnce(context) {
    return {
      FunctionDeclaration(node) {
        const [props] = node.params;

        if (
          node.id !== null &&
          /^[A-Z]/u.test(node.id.name) &&
          props?.type === "ObjectPattern" &&
          props.typeAnnotation?.typeAnnotation.type === "TSTypeLiteral"
        ) {
          context.report({
            node: props.typeAnnotation,
            messageId: "inlineProps",
          });
        }
      },
    };
  },
});
