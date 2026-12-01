import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { appUiSourceFile } from "./app-ui-source.ts";

const actionName = /^(?:action|[a-z]\w*Action)$/u;

function spreadsAction(argument: ESTree.Expression) {
  if (argument.type === "Identifier") {
    return actionName.test(argument.name);
  }

  if (argument.type === "MemberExpression") {
    return (
      argument.property.type === "Identifier" &&
      actionName.test(argument.property.name)
    );
  }

  return (
    argument.type === "CallExpression" &&
    argument.callee.type === "Identifier" &&
    (argument.callee.name === "bindAction" ||
      argument.callee.name === "defineAction")
  );
}

export const noActionSpreadRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Never spread an action, so only its definition sets its label, availability and run.",
    },
    schema: [],
    messages: {
      actionSpread:
        "Do not spread an action. Its definition owns the label, availability and run; give a subject-dependent label as a function of the subject, and fix the subject with bindAction.",
    },
  },
  createOnce(context) {
    return {
      SpreadElement(node) {
        const file = appUiSourceFile(context.filename);

        if (
          file === undefined ||
          file === "src/action/action.ts" ||
          node.parent.type !== "ObjectExpression" ||
          !spreadsAction(node.argument)
        ) {
          return;
        }

        context.report({ node, messageId: "actionSpread" });
      },
    };
  },
});
