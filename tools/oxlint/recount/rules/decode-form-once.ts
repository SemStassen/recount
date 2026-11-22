import { defineRule } from "vite-plus/lint/plugins";

import { memberPropertyName } from "../ast-utils.ts";
import { appUiSourceFile } from "./app-ui-source.ts";

export const decodeFormOnceRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "A form decodes its values once, with decodeForm.",
    },
    schema: [],
    messages: {
      decode:
        "Decode form values with decodeForm from #components/app-form.tsx, once, in the submit.",
    },
  },
  createOnce(context) {
    let hasForm = false;

    return {
      Program() {
        hasForm = context.sourceCode.text.includes("useAppForm(");
      },
      MemberExpression(node) {
        const name = memberPropertyName(node, "Schema");

        if (
          hasForm &&
          appUiSourceFile(context.filename) !== undefined &&
          name?.startsWith("decode") === true
        ) {
          context.report({ node, messageId: "decode" });
        }
      },
    };
  },
});
