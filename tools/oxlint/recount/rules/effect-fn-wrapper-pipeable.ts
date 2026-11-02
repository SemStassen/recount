import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall } from "../ast-utils.ts";

// `Effect.fn("Name.op")(function* () {...})` or `Effect.fnUntraced(function* () {...})`.
function isEffectFnBody(node: ESTree.Function): boolean {
  const { parent } = node;

  if (parent.type !== "CallExpression" || parent.arguments[0] !== node) {
    return false;
  }

  const { callee } = parent;

  return (
    (callee.type === "CallExpression" && isEffectCall(callee, "fn")) ||
    isEffectCall(parent, "fnUntraced")
  );
}

export const effectFnWrapperPipeableRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Pass a wrapper of the whole Effect.fn body, such as `transaction.run`, as a trailing argument.",
    },
    schema: [],
    messages: {
      pipeable:
        "Move the body out of `Effect.gen` and pass `{{wrapper}}` as a trailing argument of Effect.fn.",
    },
  },
  createOnce(context) {
    return {
      FunctionExpression(node) {
        if (!node.generator || !isEffectFnBody(node)) {
          return;
        }

        const [statement, ...rest] = node.body?.body ?? [];

        if (
          rest.length > 0 ||
          statement?.type !== "ReturnStatement" ||
          statement.argument?.type !== "YieldExpression" ||
          !statement.argument.delegate
        ) {
          return;
        }

        const wrapper = statement.argument.argument;

        const [effect, ...otherArguments] =
          wrapper?.type === "CallExpression" ? wrapper.arguments : [];

        if (
          wrapper?.type === "CallExpression" &&
          otherArguments.length === 0 &&
          effect?.type === "CallExpression" &&
          isEffectCall(effect, "gen")
        ) {
          context.report({
            node: wrapper,
            messageId: "pipeable",
            data: { wrapper: context.sourceCode.getText(wrapper.callee) },
          });
        }
      },
    };
  },
});
