import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { memberPropertyName } from "../ast-utils.ts";
import { appUiSourceFile } from "./app-ui-source.ts";

const atomConstructors = new Set([
  "family",
  "fn",
  "kvs",
  "make",
  "optimistic",
  "readable",
  "searchParam",
  "writable",
]);

function isAtomConstructor(node: ESTree.Node): boolean {
  if (node.type !== "CallExpression") {
    return false;
  }

  const name = memberPropertyName(node.callee, "Atom");

  return name !== null && atomConstructors.has(name);
}

function isInsideAtomConstructor(node: ESTree.Node): boolean {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (isAtomConstructor(current)) {
      return true;
    }
  }

  return false;
}

export const noAtomInComponentRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Define app-ui atoms at module level in a state or query file, never in a component file.",
    },
    schema: [],
    messages: {
      atomInComponent:
        "Defining an atom inside a `.tsx` component file couples state lifetime to UI files. Fix: move the atom to a `*-state.ts`, `*-query.ts`, or `atoms/` file and read it with hooks.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          appUiSourceFile(context.filename)?.endsWith(".tsx") === true &&
          isAtomConstructor(node) &&
          !isInsideAtomConstructor(node)
        ) {
          context.report({ node, messageId: "atomInComponent" });
        }
      },
    };
  },
});
