import { defineRule } from "vite-plus/lint/plugins";

import { appUiSourceFile } from "./app-ui-source.ts";

const pendingName = /^is(?:Pending|Loading|Saving|Submitting)/u;

export const noPendingStateRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Derive pending from the run that owns it, never set it.",
    },
    schema: [],
    messages: {
      pendingState:
        "Manual pending state `{{name}}` drifts from the running Effect when a write cancels or overlaps. Fix: derive pending from ActionButton/ActionMenu, `form.state.isSubmitting`, or the query result's `waiting` flag.",
    },
  },
  createOnce(context) {
    return {
      VariableDeclarator(node) {
        const [state] = node.id.type === "ArrayPattern" ? node.id.elements : [];

        if (
          appUiSourceFile(context.filename) === undefined ||
          node.init?.type !== "CallExpression" ||
          node.init.callee.type !== "Identifier" ||
          node.init.callee.name !== "useState" ||
          state?.type !== "Identifier" ||
          !pendingName.test(state.name)
        ) {
          return;
        }

        context.report({
          node: state,
          messageId: "pendingState",
          data: { name: state.name },
        });
      },
    };
  },
});
