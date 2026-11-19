import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { memberPropertyName, withoutPipe } from "../ast-utils.ts";
import { appUiSourceFile } from "./app-ui-source.ts";

const plainValues = new Set([
  "ArrayExpression",
  "Literal",
  "ObjectExpression",
  "TemplateLiteral",
  "UnaryExpression",
]);

function isWritableState(node: ESTree.Node | null | undefined): boolean {
  if (node?.type !== "CallExpression") {
    return false;
  }

  const name = memberPropertyName(node.callee, "Atom");
  const [value] = node.arguments;

  if (name === "kvs") {
    return true;
  }

  return name === "make" && value !== undefined && plainValues.has(value.type);
}

function statesLifetime(node: ESTree.Node | null | undefined): boolean {
  if (node?.type !== "CallExpression" || withoutPipe(node) === node) {
    return false;
  }

  return node.arguments.some((argument) => {
    const target =
      argument.type === "CallExpression" ? argument.callee : argument;

    const name = memberPropertyName(target, "Atom");

    return name === "keepAlive" || name === "setIdleTTL";
  });
}

export const atomLifetimeRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "A module-level app-ui atom that holds state says how long the state lives.",
    },
    schema: [],
    messages: {
      lifetime:
        "Pipe this state through Atom.keepAlive to keep it for the session, or Atom.setIdleTTL to keep it for a while after its last reader. Without either it resets as soon as nothing reads it.",
    },
  },
  createOnce(context) {
    return {
      VariableDeclarator(node) {
        const isModuleLevel =
          node.parent.parent?.type === "Program" ||
          node.parent.parent?.type === "ExportNamedDeclaration";

        if (
          appUiSourceFile(context.filename) !== undefined &&
          isModuleLevel &&
          isWritableState(withoutPipe(node.init)) &&
          !statesLifetime(node.init)
        ) {
          context.report({ node, messageId: "lifetime" });
        }
      },
    };
  },
});
