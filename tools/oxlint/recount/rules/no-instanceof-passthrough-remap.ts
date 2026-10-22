import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function unwrap(node: ESTree.Node): ESTree.Node {
  return node.type === "ParenthesizedExpression"
    ? unwrap(node.expression)
    : node;
}

function isParameter(node: ESTree.Node, name: string): boolean {
  const unwrapped = unwrap(node);

  return unwrapped.type === "Identifier" && unwrapped.name === name;
}

function testsInstanceOf(node: ESTree.Node, name: string): boolean {
  const unwrapped = unwrap(node);

  return (
    unwrapped.type === "BinaryExpression" &&
    unwrapped.operator === "instanceof" &&
    isParameter(unwrapped.left, name)
  );
}

function returnsParameter(node: ESTree.Node, name: string): boolean {
  if (node.type === "ReturnStatement") {
    return node.argument !== null && isParameter(node.argument, name);
  }

  return (
    node.type === "BlockStatement" &&
    node.body.length === 1 &&
    node.body[0] !== undefined &&
    returnsParameter(node.body[0], name)
  );
}

/** `e instanceof X ? e : …` or `if (e instanceof X) return e;` hands an error back unchanged. */
function passesThrough(node: ESTree.Node, name: string): boolean {
  const unwrapped = unwrap(node);

  if (unwrapped.type === "ConditionalExpression") {
    return (
      testsInstanceOf(unwrapped.test, name) &&
      isParameter(unwrapped.consequent, name)
    );
  }

  if (unwrapped.type === "IfStatement") {
    return (
      testsInstanceOf(unwrapped.test, name) &&
      returnsParameter(unwrapped.consequent, name)
    );
  }

  if (unwrapped.type === "ReturnStatement") {
    return (
      unwrapped.argument !== null && passesThrough(unwrapped.argument, name)
    );
  }

  return false;
}

export const noInstanceofPassthroughRemapRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Remap only the errors that need it instead of passing errors through with instanceof.",
    },
    schema: [],
    messages: {
      passthrough:
        "Remap only the errors that need it: catchTag the foreign tags, use timeoutOrElse for timeouts, or mapError before the already-mapped errors join.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;
        const [mapper] = node.arguments;

        if (
          callee.type !== "MemberExpression" ||
          callee.computed ||
          callee.property.type !== "Identifier" ||
          callee.property.name !== "mapError" ||
          mapper === undefined ||
          (mapper.type !== "ArrowFunctionExpression" &&
            mapper.type !== "FunctionExpression")
        ) {
          return;
        }

        const [parameter] = mapper.params;

        if (parameter?.type !== "Identifier" || mapper.body === null) {
          return;
        }

        const statements =
          mapper.body.type === "BlockStatement"
            ? mapper.body.body
            : [mapper.body];

        if (
          statements.some(
            (statement) =>
              statement !== null && passesThrough(statement, parameter.name)
          )
        ) {
          context.report({ node: mapper, messageId: "passthrough" });
        }
      },
    };
  },
});
