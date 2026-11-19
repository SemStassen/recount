import { defineRule } from "vite-plus/lint/plugins";

import { appUiSourceFile } from "./app-ui-source.ts";

const atomSetters = new Set([
  "useAtom",
  "useAtomSet",
  "useWorkspaceAtom",
  "useWorkspaceAtomSet",
]);

export const promiseModeInFormsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Only a form that owns its submit awaits a mutation atom with a promise mode.",
    },
    schema: [],
    messages: {
      promiseMode:
        "Only a form that owns its submit awaits a mutation atom. Run an Effect function through useRunEffect instead.",
    },
  },
  createOnce(context) {
    let hasForm = false;

    return {
      Program() {
        hasForm = context.sourceCode.text.includes("useAppForm(");
      },
      CallExpression(node) {
        if (
          hasForm ||
          appUiSourceFile(context.filename) === undefined ||
          node.callee.type !== "Identifier" ||
          !atomSetters.has(node.callee.name)
        ) {
          return;
        }

        const isPromiseMode = node.arguments.some(
          (argument) =>
            argument.type === "ObjectExpression" &&
            argument.properties.some(
              (property) =>
                property.type === "Property" &&
                property.key.type === "Identifier" &&
                property.key.name === "mode" &&
                property.value.type === "Literal" &&
                (property.value.value === "promise" ||
                  property.value.value === "promiseExit")
            )
        );

        if (isPromiseMode) {
          context.report({ node, messageId: "promiseMode" });
        }
      },
    };
  },
});
