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
        "Key a service `@recount/<package>/<ClassName>`, with the capability (`@recount/domain/<capability>/<ClassName>`) in between, so every key is unique and names where the service lives.",
    },
    schema: [],
    messages: {
      serviceKey:
        'This `Context.Service` key does not match its package and capability path. Mismatched keys risk colliding or drifting from module ownership. Fix: set the service key to `"{{expected}}"`.',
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

        // Two capabilities may use the same class name.
        const expected = `@recount/${[source.name, capability(source), id.name].filter(Boolean).join("/")}`;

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
