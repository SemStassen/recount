import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { owner } from "./import-ownership.ts";

function isEffectErrorSuperClass(
  superClass: ESTree.Expression | null
): boolean {
  if (superClass?.type !== "CallExpression") {
    return false;
  }

  const factory =
    superClass.callee.type === "CallExpression"
      ? superClass.callee.callee
      : superClass.callee;

  if (factory.type === "Identifier") {
    return factory.name === "TaggedError";
  }

  return (
    factory.type === "MemberExpression" &&
    factory.object.type === "Identifier" &&
    (factory.object.name === "Schema" || factory.object.name === "Data") &&
    factory.property.type === "Identifier" &&
    /^(?:TaggedError|Error)$/u.test(factory.property.name)
  );
}

export const noProtocolErrorsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Define errors in the domain capability or kernel module that owns their meaning, not in protocol.",
    },
    schema: [],
    messages: {
      protocolError:
        "Protocol defines no TaggedError. Define the error in the domain capability or kernel module that owns its meaning.",
    },
  },
  createOnce(context) {
    const check = (node: ESTree.Class) => {
      const source = owner(context.filename);

      if (
        source?.name === "protocol" &&
        source.file.startsWith("src/") &&
        isEffectErrorSuperClass(node.superClass)
      ) {
        context.report({ node, messageId: "protocolError" });
      }
    };

    return { ClassDeclaration: check, ClassExpression: check };
  },
});
