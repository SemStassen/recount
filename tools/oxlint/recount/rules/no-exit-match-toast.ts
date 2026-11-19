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
        "Pass the Exit to exitToast, which maps declared errors to messages by tag. Match an Exit by hand only when the result needs more than a toast.",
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
