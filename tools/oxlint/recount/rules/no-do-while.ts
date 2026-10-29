import { defineRule } from "vite-plus/lint/plugins";

export const noDoWhileRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Use Effect combinators or a while loop instead of do-while loops.",
    },
    schema: [],
    messages: {
      doWhile:
        "Avoid do-while; its condition sits after the body. In Effect code use Stream.paginate or Effect.repeat; elsewhere use a while loop.",
    },
  },
  createOnce(context) {
    return {
      DoWhileStatement(node) {
        context.report({ node, messageId: "doWhile" });
      },
    };
  },
});
