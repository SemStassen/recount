import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall, withoutPipe } from "../ast-utils.ts";

type FunctionNode = Extract<ESTree.Node, { generator: boolean }>;

function returnedExpression(node: FunctionNode) {
  if (node.body?.type !== "BlockStatement") {
    return node.body;
  }

  const [statement, ...rest] = node.body.body;

  if (rest.length === 0 && statement?.type === "ReturnStatement") {
    return statement.argument;
  }

  return null;
}

/** Inline callbacks, such as `it.effect(() => Effect.gen(...))`, keep their arrow. */
function isNamedFunction(node: FunctionNode) {
  return (
    node.type === "FunctionDeclaration" ||
    node.parent.type === "VariableDeclarator" ||
    node.parent.type === "PropertyDefinition" ||
    node.parent.type === "MethodDefinition" ||
    (node.parent.type === "Property" && node.parent.value === node)
  );
}

export const preferEffectFnRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Write a named function that returns Effect.gen as Effect.fn or Effect.fnUntraced.",
    },
    schema: [],
    messages: {
      effectFn:
        'Write this function as Effect.fn("Name.op")(function* (...) {...}) or, without a span, Effect.fnUntraced(function* (...) {...}). Move a trailing .pipe(...) into its trailing arguments.',
    },
  },
  createOnce(context) {
    const check = (node: FunctionNode) => {
      if (node.generator || !isNamedFunction(node)) {
        return;
      }

      const effect = withoutPipe(returnedExpression(node));

      if (effect?.type === "CallExpression" && isEffectCall(effect, "gen")) {
        context.report({ node, messageId: "effectFn" });
      }
    };

    return {
      ArrowFunctionExpression: check,
      FunctionDeclaration: check,
      FunctionExpression: check,
    };
  },
});
