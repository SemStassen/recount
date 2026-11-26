import { defineRule } from "vite-plus/lint/plugins";

import { owner } from "./import-ownership.ts";

const isCommandName = (name: string) => /^[A-Z]\w*Command$/u.test(name);

export const rpcHandlerTakesCommandRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "An RPC handler passes the decoded Command on and never makes one, because the client made it.",
    },
    schema: [],
    messages: {
      handlerMakesCommand:
        "The client makes the Command and the RPC decodes it whole. Pass the decoded Command to its dispatcher instead of making one here.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const source = owner(context.filename);

        if (
          source?.name === "runtime-server" &&
          source.file.startsWith("src/rpc/") &&
          node.callee.type === "MemberExpression" &&
          node.callee.object.type === "Identifier" &&
          node.callee.property.type === "Identifier" &&
          isCommandName(node.callee.object.name) &&
          (node.callee.property.name === "make" ||
            node.callee.property.name === "makeEffect")
        ) {
          context.report({ node, messageId: "handlerMakesCommand" });
        }
      },
    };
  },
});
