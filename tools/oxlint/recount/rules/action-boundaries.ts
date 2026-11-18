import { defineRule } from "vite-plus/lint/plugins";

export const actionBoundariesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep actions in `*-actions.ts` and their confirmation behind `context.confirm`.",
    },
    schema: [],
    messages: {
      outsideActionsFile:
        "Define actions in `features/<area>/<entity>-actions.ts`, so every surface and the conventions test find them.",
      directConfirm:
        "Ask through `context.confirm` inside the action's `run`, so no caller can skip the question.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type === "Identifier" &&
          node.callee.name === "defineAction" &&
          !/-actions\.tsx?$/u.test(context.filename)
        ) {
          context.report({ node, messageId: "outsideActionsFile" });
        }
      },
      ImportSpecifier(node) {
        if (
          node.imported.type === "Identifier" &&
          node.imported.name === "confirmAction" &&
          !context.filename.endsWith("/hooks/use-action-context.ts")
        ) {
          context.report({ node, messageId: "directConfirm" });
        }
      },
    };
  },
});
