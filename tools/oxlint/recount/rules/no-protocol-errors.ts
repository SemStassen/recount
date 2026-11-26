import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { owner } from "./import-ownership.ts";

const errorFactoryNames = new Set([
  "TaggedError",
  "TaggedErrorClass",
  "Error",
  "ErrorClass",
]);

function isEffectErrorSuperClass(
  superClass: ESTree.Expression | null,
  aliasedErrorFactories: ReadonlySet<string>
): boolean {
  if (superClass?.type !== "CallExpression") {
    return false;
  }

  const factory =
    superClass.callee.type === "CallExpression"
      ? superClass.callee.callee
      : superClass.callee;

  if (factory.type === "Identifier") {
    return (
      errorFactoryNames.has(factory.name) ||
      aliasedErrorFactories.has(factory.name)
    );
  }

  return (
    factory.type === "MemberExpression" &&
    factory.property.type === "Identifier" &&
    errorFactoryNames.has(factory.property.name)
  );
}

function isTaggedStructCall(
  init: ESTree.Expression | null,
  aliasedTaggedStruct: ReadonlySet<string>
): boolean {
  if (init?.type !== "CallExpression") {
    return false;
  }

  if (init.callee.type === "Identifier") {
    return (
      init.callee.name === "TaggedStruct" ||
      aliasedTaggedStruct.has(init.callee.name)
    );
  }

  return (
    init.callee.type === "MemberExpression" &&
    init.callee.property.type === "Identifier" &&
    init.callee.property.name === "TaggedStruct"
  );
}

export const noProtocolErrorsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Define domain and kernel errors in the module that owns their meaning, not in protocol.",
    },
    schema: [],
    messages: {
      protocolError:
        "Protocol defines no domain error schemas; only src/rpc/sync.ts defines sync wire-compatibility errors. Define domain errors in the domain capability or kernel module that owns their meaning.",
    },
  },
  createOnce(context) {
    const aliasedErrorFactories = new Set<string>();
    const aliasedTaggedStruct = new Set<string>();

    const isInProtocolSrc = () => {
      const source = owner(context.filename);

      return (
        source?.name === "protocol" &&
        source.file.startsWith("src/") &&
        source.file !== "src/rpc/sync.ts"
      );
    };

    const checkClass = (node: ESTree.Class) => {
      if (
        isInProtocolSrc() &&
        isEffectErrorSuperClass(node.superClass, aliasedErrorFactories)
      ) {
        context.report({ node, messageId: "protocolError" });
      }
    };

    return {
      Program() {
        aliasedErrorFactories.clear();
        aliasedTaggedStruct.clear();
      },
      ImportSpecifier(node) {
        if (node.imported.type !== "Identifier") {
          return;
        }

        if (errorFactoryNames.has(node.imported.name)) {
          aliasedErrorFactories.add(node.local.name);
        }

        if (node.imported.name === "TaggedStruct") {
          aliasedTaggedStruct.add(node.local.name);
        }
      },
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
      VariableDeclarator(node) {
        if (
          isInProtocolSrc() &&
          node.id.type === "Identifier" &&
          node.id.name.endsWith("Error") &&
          isTaggedStructCall(node.init, aliasedTaggedStruct)
        ) {
          context.report({ node, messageId: "protocolError" });
        }
      },
    };
  },
});
