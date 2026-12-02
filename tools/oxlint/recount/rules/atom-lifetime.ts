import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { memberPropertyName } from "../ast-utils.ts";
import { appUiSourceFile } from "./app-ui-source.ts";

const plainValues = new Set([
  "ArrayExpression",
  "Literal",
  "ObjectExpression",
  "TemplateLiteral",
  "UnaryExpression",
]);

const collectionConstructors = new Set(["Map", "Set"]);

const effectStateConstructors = new Map<string, ReadonlySet<string>>([
  ["Chunk", new Set(["empty", "make"])],
  ["HashMap", new Set(["empty", "make"])],
  ["HashSet", new Set(["empty", "make"])],
  ["Option", new Set(["none", "some"])],
]);

function unwrapTypeAssertions(
  node: ESTree.Node | null | undefined
): ESTree.Node | null | undefined {
  let current = node;

  while (
    current?.type === "TSAsExpression" ||
    current?.type === "TSSatisfiesExpression"
  ) {
    current = current.expression;
  }

  return current;
}

function isStateInitializer(node: ESTree.Node | null | undefined): boolean {
  const value = unwrapTypeAssertions(node);

  if (value === null || value === undefined) {
    return false;
  }

  if (plainValues.has(value.type)) {
    return true;
  }

  if (
    value.type === "NewExpression" &&
    value.callee.type === "Identifier" &&
    collectionConstructors.has(value.callee.name)
  ) {
    return true;
  }

  if (
    value.type === "CallExpression" &&
    value.callee.type === "MemberExpression" &&
    !value.callee.computed &&
    value.callee.object.type === "Identifier" &&
    value.callee.property.type === "Identifier"
  ) {
    const methods = effectStateConstructors.get(value.callee.object.name);

    return methods?.has(value.callee.property.name) ?? false;
  }

  return false;
}

function unwrapPipeChain(node: ESTree.Node | null | undefined) {
  let current = node;
  const steps: Array<ESTree.Node> = [];

  while (current?.type === "CallExpression") {
    if (
      current.callee.type === "MemberExpression" &&
      !current.callee.computed &&
      current.callee.property.type === "Identifier" &&
      current.callee.property.name === "pipe"
    ) {
      steps.push(...current.arguments);
      current = current.callee.object;
      continue;
    }

    if (
      current.callee.type === "Identifier" &&
      current.callee.name === "pipe" &&
      current.arguments.length >= 1
    ) {
      const [first, ...rest] = current.arguments;
      steps.push(...rest);
      current = first;
      continue;
    }

    break;
  }

  return { root: current, steps };
}

function isWritableState(node: ESTree.Node | null | undefined): boolean {
  if (node?.type !== "CallExpression") {
    return false;
  }

  const name = memberPropertyName(node.callee, "Atom");
  const [value] = node.arguments;

  if (name === "kvs") {
    return true;
  }

  return name === "make" && isStateInitializer(value);
}

function statesLifetime(steps: ReadonlyArray<ESTree.Node>): boolean {
  return steps.some((step) => {
    const target = step.type === "CallExpression" ? step.callee : step;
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
        "Module-level state atom omits a lifetime policy, so it resets as soon as nothing reads it. Fix: pipe it through `Atom.keepAlive` for session state or `Atom.setIdleTTL(Duration.seconds(...))` for temporary caches.",
    },
  },
  createOnce(context) {
    return {
      VariableDeclarator(node) {
        const isModuleLevel =
          node.parent.parent?.type === "Program" ||
          node.parent.parent?.type === "ExportNamedDeclaration";

        if (appUiSourceFile(context.filename) === undefined || !isModuleLevel) {
          return;
        }

        const { root, steps } = unwrapPipeChain(node.init);

        if (isWritableState(root) && !statesLifetime(steps)) {
          context.report({ node, messageId: "lifetime" });
        }
      },
    };
  },
});
