import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { appUiSourceFile } from "./app-ui-source.ts";

const componentOrHookName = /^(?:[A-Z]|use[A-Z])/u;

function functionName(node: ESTree.Node): string | undefined {
  if (
    (node.type === "FunctionDeclaration" ||
      node.type === "FunctionExpression") &&
    node.id?.type === "Identifier"
  ) {
    return node.id.name;
  }

  if (
    (node.type === "ArrowFunctionExpression" ||
      node.type === "FunctionExpression") &&
    node.parent.type === "VariableDeclarator" &&
    node.parent.id.type === "Identifier"
  ) {
    return node.parent.id.name;
  }

  return undefined;
}

function isInsideComponentOrHook(node: ESTree.Node): boolean {
  for (let current = node.parent; current !== null; current = current.parent) {
    const name = functionName(current);

    if (name !== undefined && componentOrHookName.test(name)) {
      return true;
    }
  }

  return false;
}

export const noGeneratorInComponentRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Hoist Effect generator functions out of React components and hooks so React Compiler can optimize them.",
    },
    schema: [],
    messages: {
      generatorInComponent:
        "Inline generator function inside a component or hook causes React Compiler to skip optimizing it. Fix: use `withExitToast` with `.pipe(...)`, or hoist `Effect.fnUntraced(function* (...) { ... })` to module level.",
    },
  },
  createOnce(context) {
    const check = (node: ESTree.Function) => {
      if (
        appUiSourceFile(context.filename) !== undefined &&
        node.generator &&
        isInsideComponentOrHook(node)
      ) {
        context.report({ node, messageId: "generatorInComponent" });
      }
    };

    return {
      FunctionExpression: check,
      FunctionDeclaration: check,
    };
  },
});
