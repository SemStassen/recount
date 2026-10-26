import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const catchOperators = new Set([
  "catch",
  "catchIf",
  "catchTag",
  "catchTags",
  "catchFilter",
]);

const isEffectMember = (node: ESTree.Node, names: ReadonlySet<string>) =>
  node.type === "MemberExpression" &&
  !node.computed &&
  node.object.type === "Identifier" &&
  node.object.name === "Effect" &&
  node.property.type === "Identifier" &&
  names.has(node.property.name);

const succeeds = new Set(["succeed"]);

// What a handler returns: its expression body, or the argument of a single-return body.
const returnedValue = (body: ESTree.Node) => {
  if (body.type !== "BlockStatement") {
    return body;
  }

  const [onlyStatement] = body.body;

  return onlyStatement?.type === "ReturnStatement" && body.body.length === 1
    ? onlyStatement.argument
    : null;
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
    isEffectMember(returned.callee, succeeds) &&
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
        "This turns the error into a success value. Branch on `yield* Effect.result(...)` instead.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!isEffectMember(node.callee, catchOperators)) {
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
