import { defineRule } from "vite-plus/lint/plugins";

export const useMutateDestructuredRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Destructure `useMutate()` in a `const { ... }` declaration, so every write reads `mutate` and `isPending` by the same names.",
    },
    schema: [],
    messages: {
      destructure:
        "Write `const { mutate, isPending } = useMutate();` with only the names you use.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type !== "Identifier" ||
          node.callee.name !== "useMutate"
        ) {
          return;
        }

        const { parent } = node;

        if (
          parent.type === "VariableDeclarator" &&
          parent.init === node &&
          parent.id.type === "ObjectPattern" &&
          parent.parent.type === "VariableDeclaration" &&
          parent.parent.kind === "const"
        ) {
          return;
        }

        context.report({ node, messageId: "destructure" });
      },
    };
  },
});
