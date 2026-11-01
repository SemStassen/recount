import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { capability, owner } from "./import-ownership.ts";

// `Context.Service<...>()` or `AtomRpc.Service<...>()`, the call that takes the key.
function isServiceFactory(node: ESTree.Node): boolean {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    node.callee.property.type === "Identifier" &&
    node.callee.property.name === "Service"
  );
}

export const serviceKeyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Key a service `@recount/<package>/<ClassName>`, with the capability (`@recount/domain/<capability>/<ClassName>`) or protocol version (`@recount/protocol/rpc/v<n>/<ClassName>`) in between, so every key is unique and names where the service lives.",
    },
    schema: [],
    messages: {
      serviceKey: "Key this service `{{expected}}`.",
    },
  },
  createOnce(context) {
    return {
      ClassDeclaration(node) {
        const { id, superClass } = node;
        const source = owner(context.filename);

        if (
          id === null ||
          source === undefined ||
          superClass?.type !== "CallExpression" ||
          !isServiceFactory(superClass.callee)
        ) {
          return;
        }

        const [key] = superClass.arguments;

        // A protocol version is its own namespace: `rpc/v2` may reuse a v1 class name.
        const version = /^src\/(?<version>rpc\/v\d+)\//u.exec(source.file)
          ?.groups?.version;

        // Capabilities may reuse a class name, such as an ImportLock in two of them.
        const namespace = capability(source) ?? version;

        const expected = `@recount/${[source.name, namespace, id.name].filter(Boolean).join("/")}`;

        if (key?.type !== "Literal" || key.value !== expected) {
          context.report({
            node: key ?? superClass,
            messageId: "serviceKey",
            data: { expected },
          });
        }
      },
    };
  },
});
