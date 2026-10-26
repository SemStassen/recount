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
        "Yield `{{service}}` into a const first (`const store = yield* {{service}};`), so the generator's opening lines list what it depends on.",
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
