import { defineRule } from "vite-plus/lint/plugins";

export const noAwaitedNavigationRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description: "Start navigation with void instead of awaiting it.",
    },
    schema: [],
    messages: {
      awaitedNavigation:
        "Use `void navigate(...)`. Pending state comes from the mutation, so nothing waits for the route change. Disable this line with a reason when later code needs the new route.",
    },
  },
  createOnce(context) {
    return {
      AwaitExpression(node) {
        const call = node.argument;

        if (call.type !== "CallExpression") {
          return;
        }

        const { callee } = call;

        const isNavigate =
          (callee.type === "Identifier" && callee.name === "navigate") ||
          (callee.type === "MemberExpression" &&
            callee.property.type === "Identifier" &&
            callee.property.name === "navigate");

        if (isNavigate) {
          context.report({ node, messageId: "awaitedNavigation" });
        }
      },
    };
  },
});
