import { defineRule } from "vite-plus/lint/plugins";

export const noModuleLevelMutableStateRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Keep state out of module-level `let` and `var` bindings.",
    },
    schema: [],
    messages: {
      mutableState:
        "Module-level state is shared by every caller and every test. Hold it in a service, a Ref or an atom.",
    },
  },
  createOnce(context) {
    return {
      VariableDeclaration(node) {
        const scope =
          node.parent.type === "ExportNamedDeclaration"
            ? node.parent.parent
            : node.parent;

        if (
          scope.type === "Program" &&
          (node.kind === "let" || node.kind === "var")
        ) {
          context.report({ node, messageId: "mutableState" });
        }
      },
    };
  },
});
