import { defineRule } from "vite-plus/lint/plugins";

export const noInlineServiceYieldRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Yield each Effect service into a named const before using it.",
    },
    schema: [],
    messages: {
      inlineServiceYield:
        "This expression yields `{{service}}` inline to call a member. Inline service yields scatter dependencies across the body. Fix: bind `const store = yield* {{service}};` at the top of the generator.",
    },
  },
  createOnce(context) {
    return {
      MemberExpression(node) {
        const { object } = node;

        if (
          object.type === "YieldExpression" &&
          object.delegate &&
          object.argument?.type === "Identifier" &&
          /^[A-Z]/u.test(object.argument.name)
        ) {
          context.report({
            node: object,
            messageId: "inlineServiceYield",
            data: { service: object.argument.name },
          });
        }
      },
    };
  },
});
