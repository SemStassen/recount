import { defineRule } from "vite-plus/lint/plugins";

export const noDynamicImportRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Use static imports so modules stay analyzable and bundle predictably.",
    },
    schema: [],
    messages: {
      dynamicImport:
        "Use a static import; dynamic imports hide dependencies from analysis and bundling. Disable this line with a reason when loading lazily is the point.",
    },
  },
  createOnce(context) {
    return {
      ImportExpression(node) {
        context.report({ node, messageId: "dynamicImport" });
      },
    };
  },
});
