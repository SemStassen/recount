import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { calleeName, readExpect } from "../test-ast-utils.ts";

function isDocumentRoot(node: ESTree.Node | undefined): boolean {
  return (
    node?.type === "MemberExpression" &&
    !node.computed &&
    node.property.type === "Identifier" &&
    node.property.name === "documentElement" &&
    node.object.type === "Identifier" &&
    node.object.name === "document"
  );
}

function isUnderDocumentRoot(node: ESTree.Node): boolean {
  let current: ESTree.Node = node;

  while (
    current.type === "MemberExpression" ||
    current.type === "CallExpression"
  ) {
    if (isDocumentRoot(current)) {
      return true;
    }

    current =
      current.type === "CallExpression" ? current.callee : current.object;
  }

  return false;
}

function isClassCallRead(node: ESTree.CallExpression): boolean {
  const name = calleeName(node.callee);
  const [firstArg] = node.arguments;

  if (
    name === "getAttribute" &&
    firstArg?.type === "Literal" &&
    firstArg.value === "class"
  ) {
    return true;
  }

  return (
    name === "contains" &&
    node.callee.type === "MemberExpression" &&
    node.callee.object.type === "MemberExpression" &&
    !node.callee.object.computed &&
    node.callee.object.property.type === "Identifier" &&
    node.callee.object.property.name === "classList"
  );
}

function isClassRead(node: ESTree.Node | undefined): boolean {
  if (node == null || isUnderDocumentRoot(node)) {
    return false;
  }

  if (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.property.type === "Identifier" &&
    node.property.name === "className"
  ) {
    return true;
  }

  return node.type === "CallExpression" && isClassCallRead(node);
}

export const noClassnameAssertionsRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow assertions on an element's CSS class list.",
    },
    schema: [],
    messages: {
      classname:
        "This test asserts on an element's CSS class list. Class assertions pin styling instead of behavior and break on restyles. Fix: assert user-observable role, text, `aria-*`, or `data-*` attributes instead.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const expectation = readExpect(node);

        if (expectation == null) {
          return;
        }

        const isRootClass =
          expectation.matcher === "toHaveClass" &&
          isDocumentRoot(expectation.subject);

        if (
          (expectation.matcher === "toHaveClass" && !isRootClass) ||
          isClassRead(expectation.subject)
        ) {
          context.report({ node, messageId: "classname" });
        }
      },
    };
  },
});
