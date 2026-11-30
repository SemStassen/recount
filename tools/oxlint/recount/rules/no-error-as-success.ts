import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall, memberPropertyName } from "../ast-utils.ts";

const catchOperators = new Set([
  "catch",
  "catchIf",
  "catchTag",
  "catchTags",
  "catchFilter",
]);

// What a handler returns: its expression body, or the argument of a body with a single return.
const returnedValue = (body: ESTree.Node) => {
  if (body.type !== "BlockStatement") {
    return body;
  }

  const [onlyStatement] = body.body;

  if (onlyStatement?.type === "ReturnStatement" && body.body.length === 1) {
    return onlyStatement.argument;
  }

  return null;
};

// `(error) => Effect.succeed(error)`.
const returnsItsError = (node: ESTree.Node) => {
  if (
    (node.type !== "ArrowFunctionExpression" &&
      node.type !== "FunctionExpression") ||
    node.body === null
  ) {
    return false;
  }

  const [error] = node.params;
  const returned = returnedValue(node.body);

  return (
    error?.type === "Identifier" &&
    returned?.type === "CallExpression" &&
    isEffectCall(returned, "succeed") &&
    returned.arguments[0]?.type === "Identifier" &&
    returned.arguments[0].name === error.name
  );
};

export const noErrorAsSuccessRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Keep failures in the error channel instead of catching them into a success value.",
    },
    schema: [],
    messages: {
      errorAsSuccess:
        "This handler turns an error into a normal success value. Mixing errors into the success channel loses failure semantics. Fix: inspect `yield* Effect.result(...)` with `Result.isFailure` / `Result.match`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          !catchOperators.has(memberPropertyName(node.callee, "Effect") ?? "")
        ) {
          return;
        }

        const handlers = node.arguments.flatMap(
          (argument): ReadonlyArray<ESTree.Node> =>
            argument.type === "ObjectExpression"
              ? argument.properties.flatMap((property) =>
                  property.type === "Property" ? [property.value] : []
                )
              : [argument]
        );

        for (const handler of handlers) {
          if (returnsItsError(handler)) {
            context.report({ node: handler, messageId: "errorAsSuccess" });
          }
        }
      },
    };
  },
});
