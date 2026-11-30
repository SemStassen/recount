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
        "This binding declares mutable module-level state. Module-level `let` and `var` leak state across concurrent requests and shared-worker tests. Fix: hold state in a service, an Effect `Ref` inside a Layer, or an atom.",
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
