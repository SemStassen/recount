import { defineRule } from "vite-plus/lint/plugins";

export const noAwaitInArgumentsRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Bind an awaited value to a const before you pass it to a function.",
    },
    schema: [],
    messages: {
      awaitInArguments:
        "Bind the awaited value first, for example `const exit = await pushCommands([...])`, then pass `exit`.",
    },
  },
  createOnce(context) {
    return {
      AwaitExpression(node) {
        const { parent } = node;

        if (
          (parent.type === "CallExpression" ||
            parent.type === "NewExpression") &&
          parent.arguments.some((argument) => argument === node)
        ) {
          context.report({ node, messageId: "awaitInArguments" });
        }
      },
    };
  },
});
