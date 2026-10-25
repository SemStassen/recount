import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function calledName(node: ESTree.Node): string | null {
  if (node.type !== "CallExpression") {
    return null;
  }

  const { callee } = node;

  return callee.type === "MemberExpression" &&
    callee.property.type === "Identifier"
    ? callee.property.name
    : null;
}

function isLogMember(node: ESTree.Node): boolean {
  return (
    node.type === "MemberExpression" &&
    node.object.type === "Identifier" &&
    node.object.name === "Effect" &&
    node.property.type === "Identifier" &&
    /^log(?:Error|Warning|Info|Debug)?$/u.test(node.property.name)
  );
}

/** Whether a tapError argument logs: `Effect.logError` itself, or `(error) => Effect.logError(...)`. */
function logs(handler: ESTree.Node | undefined): boolean {
  if (handler === undefined) {
    return false;
  }

  if (isLogMember(handler)) {
    return true;
  }

  return (
    handler.type === "ArrowFunctionExpression" &&
    handler.body.type === "CallExpression" &&
    isLogMember(handler.body.callee)
  );
}

export const noLogAndReplaceErrorRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Don't log an error and then replace it with a generic one; let it die or keep it typed.",
    },
    schema: [],
    messages: {
      logAndReplace:
        "This logs the error and then replaces it, so callers get a generic failure with no cause. If no caller can act on it, let it die (`Effect.orDie`); otherwise keep the typed error or map it to one that says what went wrong.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (calledName(node) !== "pipe") {
          return;
        }

        const logged = node.arguments.findIndex(
          (argument) =>
            calledName(argument) === "tapError" &&
            argument.type === "CallExpression" &&
            logs(argument.arguments[0])
        );

        if (logged === -1) {
          return;
        }

        const replaced = node.arguments
          .slice(logged + 1)
          .find((argument) => calledName(argument) === "mapError");

        if (replaced !== undefined) {
          context.report({ node: replaced, messageId: "logAndReplace" });
        }
      },
    };
  },
});
