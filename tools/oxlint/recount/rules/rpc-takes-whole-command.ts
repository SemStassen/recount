import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { owner } from "./import-ownership.ts";

const isCommandName = (name: string) => /^[A-Z]\w*Command$/u.test(name);

const isMemberCall = (
  node: ESTree.CallExpression,
  matches: (objectName: string, propertyName: string) => boolean
) =>
  node.callee.type === "MemberExpression" &&
  node.callee.object.type === "Identifier" &&
  node.callee.property.type === "Identifier" &&
  matches(node.callee.object.name, node.callee.property.name);

export const rpcTakesWholeCommandRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Send a Command over RPC whole: protocol declares it with commandRpc, and handlers pass the decoded Command on.",
    },
    schema: [],
    messages: {
      spelledCommandRpc:
        "Declare an RPC that submits a Command with `commandRpc(Command, success)`, so its name, payload and errors come from the Command.",
      handlerMakesCommand:
        "The client makes the Command and the RPC decodes it whole. Pass the decoded Command to its Operation instead of making one here.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const source = owner(context.filename);

        if (
          source?.name === "protocol" &&
          source.file.startsWith("src/rpc/") &&
          source.file !== "src/rpc/command-rpc.ts" &&
          source.file !== "src/rpc/sync.ts" &&
          isMemberCall(
            node,
            (object, property) => object === "Rpc" && property === "make"
          ) &&
          /\b[A-Z]\w*Command\b/u.test(context.sourceCode.getText(node))
        ) {
          context.report({ node, messageId: "spelledCommandRpc" });
        }

        if (
          source?.name === "runtime-server" &&
          source.file.startsWith("src/rpc/") &&
          isMemberCall(
            node,
            (object, property) =>
              isCommandName(object) &&
              (property === "make" || property === "makeEffect")
          )
        ) {
          context.report({ node, messageId: "handlerMakesCommand" });
        }
      },
    };
  },
});
