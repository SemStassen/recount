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
        "Pass a wrapper of the whole Effect.fn body, such as `withTransaction`, as a trailing argument.",
    },
    schema: [],
    messages: {
      pipeable:
        "This `Effect.fn` body wraps an inner `Effect.gen` with `{{wrapper}}`. Nesting `Effect.gen` inside `Effect.fn` adds indentation and hides function-level combinators. Fix: move the generator statements into `Effect.fn` and pass `{{wrapper}}` as a trailing argument.",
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
