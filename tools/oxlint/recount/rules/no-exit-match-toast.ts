import { defineRule } from "vite-plus/lint/plugins";

import { memberPropertyName } from "../ast-utils.ts";
import { appUiSourceFile } from "./app-ui-source.ts";

export const noExitMatchToastRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Turn a write's Exit into toasts with exitToast.",
    },
    schema: [],
    messages: {
      exitMatchToast:
        "`Exit.match` adding toasts duplicates failure formatting and skips unexpected-failure reporting. Fix: pass the `Exit` to `yield* showExitToast(exit, { failure: ..., errorMessages: ... })`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const [, cases] = node.arguments;

        if (
          appUiSourceFile(context.filename) === undefined ||
          memberPropertyName(node.callee, "Exit") !== "match" ||
          cases?.type !== "ObjectExpression"
        ) {
          return;
        }

        const toastsOnFailure = cases.properties.some(
          (property) =>
            property.type === "Property" &&
            property.key.type === "Identifier" &&
            property.key.name === "onFailure" &&
            context.sourceCode.getText(property.value).includes(".add(")
        );

        if (toastsOnFailure) {
          context.report({ node, messageId: "exitMatchToast" });
        }
      },
    };
  },
});
