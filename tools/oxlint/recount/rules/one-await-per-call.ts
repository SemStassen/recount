import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function isAwaited(argument: ESTree.Node): boolean {
  return (
    argument.type === "AwaitExpression" ||
    (argument.type === "YieldExpression" && argument.delegate)
  );
}

function checkArguments(
  node: ESTree.CallExpression | ESTree.NewExpression,
  report: (node: ESTree.Node) => void
) {
  if (node.arguments.filter(isAwaited).length >= 2) {
    report(node);
  }
}

export const oneAwaitPerCallRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Allow at most one `await` or `yield*` among the arguments of one call, so the order of effects stays visible.",
    },
    schema: [],
    messages: {
      severalAwaits:
        "This call evaluates multiple `yield*` or `await` expressions inside its arguments. Inline multi-step arguments obscure execution and failure order. Fix: bind each effectful result to a `const` first, in the order they run.",
    },
  },
  createOnce(context) {
    const report = (node: ESTree.Node) => {
      context.report({ node, messageId: "severalAwaits" });
    };

    return {
      CallExpression(node) {
        checkArguments(node, report);
      },
      NewExpression(node) {
        checkArguments(node, report);
      },
    };
  },
});
