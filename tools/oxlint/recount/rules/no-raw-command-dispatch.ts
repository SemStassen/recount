import { defineRule } from "vite-plus/lint/plugins";

export const noRawCommandDispatchRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Only the push handler dispatches a Command; an Operation dispatches its nested Commands through NestedDispatch.",
    },
    schema: [],
    messages: {
      rawDispatch:
        "Push the Command, or dispatch it inside an Operation with nestedDispatch.within(Command). That runs it in the Operation's transaction, logs it under the Operation's Command, and accepts only Commands the outer Command's permissions cover.",
    },
  },
  createOnce(context) {
    return {
      MemberExpression(node) {
        if (
          node.object.type === "Identifier" &&
          node.object.name === "commandDispatcher" &&
          node.property.type === "Identifier" &&
          node.property.name === "dispatch"
        ) {
          context.report({ node, messageId: "rawDispatch" });
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type === "ObjectPattern" &&
          node.init?.type === "Identifier" &&
          node.init.name === "commandDispatcher" &&
          node.id.properties.some(
            (property) =>
              property.type === "Property" &&
              property.key.type === "Identifier" &&
              property.key.name === "dispatch"
          )
        ) {
          context.report({ node, messageId: "rawDispatch" });
        }
      },
    };
  },
});
