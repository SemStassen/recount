import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function isRunPromise(node: ESTree.Node): boolean {
  const call = node.type === "AwaitExpression" ? node.argument : node;

  return (
    call.type === "CallExpression" &&
    call.callee.type === "MemberExpression" &&
    call.callee.object.type === "Identifier" &&
    call.callee.object.name === "Effect" &&
    call.callee.property.type === "Identifier" &&
    ["runPromise", "runPromiseExit"].includes(call.callee.property.name)
  );
}

export const preferRunMainRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Run a script's program with `runMain`, which interrupts on SIGINT and SIGTERM, runs finalizers and sets the exit code.",
    },
    schema: [],
    messages: {
      runMain:
        "Run the program with `NodeRuntime.runMain` or `BunRuntime.runMain`. It handles signals, finalizers and the exit code.",
    },
  },
  createOnce(context) {
    return {
      ExpressionStatement(node) {
        if (node.parent.type === "Program" && isRunPromise(node.expression)) {
          context.report({ node, messageId: "runMain" });
        }
      },
    };
  },
});
