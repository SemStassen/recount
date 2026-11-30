import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree, Scope } from "vite-plus/lint/plugins";

import {
  isModuleScopedNode,
  resolveImportIdentity,
  staticMemberPropertyName,
  unwrapExpression,
} from "../ast-utils.ts";

const waitingConstructors = new Map<string, ReadonlySet<string>>([
  ["Deferred", new Set(["make", "makeUnsafe"])],
  ["Cache", new Set(["make", "makeWith"])],
  ["Ref", new Set(["make", "makeUnsafe"])],
  ["Semaphore", new Set(["make", "makeUnsafe"])],
  ["Queue", new Set(["make", "bounded", "unbounded", "dropping", "sliding"])],
  ["Latch", new Set(["make", "makeUnsafe"])],
  ["PubSub", new Set(["make", "bounded", "unbounded", "dropping", "sliding"])],
  ["PartitionedSemaphore", new Set(["make", "makeUnsafe"])],
  ["TxSemaphore", new Set(["make"])],
]);

function waitingConstructorName(
  node: ESTree.CallExpression,
  getScope: (target: ESTree.Node) => Scope
): string | null {
  const scope = getScope(node);
  const callee = unwrapExpression(node.callee);
  const direct = resolveImportIdentity(callee, scope, getScope);

  if (direct?.module.startsWith("effect/") === true && direct.name !== null) {
    const primitive = direct.module.slice("effect/".length);

    if (waitingConstructors.get(primitive)?.has(direct.name) === true) {
      return direct.name;
    }
  }

  if (callee.type !== "MemberExpression") {
    return null;
  }

  const method = staticMemberPropertyName(callee);

  if (method === null) {
    return null;
  }

  const owner = resolveImportIdentity(callee.object, scope, getScope);

  if (owner?.module === "effect" && owner.name !== null) {
    return waitingConstructors.get(owner.name)?.has(method) === true
      ? method
      : null;
  }

  if (owner?.module.startsWith("effect/") === true && owner.name === null) {
    const primitive = owner.module.slice("effect/".length);

    return waitingConstructors.get(primitive)?.has(method) === true
      ? method
      : null;
  }

  return null;
}

function isLayerOwnedConstruction(
  node: ESTree.CallExpression,
  constructorName: string,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  if (
    constructorName === "makeUnsafe" ||
    node.parent.type !== "CallExpression"
  ) {
    return false;
  }

  const target = unwrapExpression(node.parent.callee);
  const scope = getScope(node.parent);
  const direct = resolveImportIdentity(target, scope, getScope);

  if (direct?.module === "effect/Layer") {
    return direct.name === "effect" || direct.name === "effectDiscard";
  }

  if (target.type !== "MemberExpression") {
    return false;
  }

  const method = staticMemberPropertyName(target);

  if (method !== "effect" && method !== "effectDiscard") {
    return false;
  }

  const owner = resolveImportIdentity(target.object, scope, getScope);

  return (
    (owner?.module === "effect" && owner.name === "Layer") ||
    (owner?.module === "effect/Layer" && owner.name === null)
  );
}

function isDurableObjectInstanceField(
  field: ESTree.PropertyDefinition,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  if (field.static) {
    return false;
  }

  const owner = field.parent.parent;

  if (
    owner === null ||
    (owner.type !== "ClassDeclaration" && owner.type !== "ClassExpression") ||
    owner.superClass === null
  ) {
    return false;
  }

  const identity = resolveImportIdentity(
    owner.superClass,
    getScope(field),
    getScope
  );

  return (
    identity?.module === "cloudflare:workers" &&
    identity.name === "DurableObject"
  );
}

function hasSharedOwner(
  node: ESTree.Node,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  let current: ESTree.Node | null = node.parent;

  while (current !== null) {
    if (
      current.type === "ArrowFunctionExpression" ||
      current.type === "FunctionExpression" ||
      current.type === "FunctionDeclaration"
    ) {
      return false;
    }

    if (current.type === "PropertyDefinition") {
      return !isDurableObjectInstanceField(current, getScope);
    }

    if (
      current.type === "VariableDeclarator" &&
      current.parent.type === "VariableDeclaration" &&
      current.parent.kind === "const" &&
      isModuleScopedNode(current)
    ) {
      return true;
    }

    current = current.parent;
  }

  return false;
}

export const sharedWaitersRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep Deferred, Cache, Ref, Semaphore, Queue, Latch and PubSub construction out of module const bindings and shared class fields.",
    },
    schema: [],
    messages: {
      sharedWaiter:
        "This waiting primitive lives at module scope or on a shared class field. Concurrent requests then share its pending state and can hang or fail each other. Fix: construct it inside a request-scoped Effect or `Layer.effect(Service, ...)`, never in a module `const` or `Layer.succeed(Service, Ref.makeUnsafe(...))`.",
    },
  },
  createOnce(context) {
    const getScope = (node: ESTree.Node) => context.sourceCode.getScope(node);

    return {
      CallExpression(node) {
        if (!hasSharedOwner(node, getScope)) {
          return;
        }

        const constructorName = waitingConstructorName(node, getScope);

        if (
          constructorName !== null &&
          !isLayerOwnedConstruction(node, constructorName, getScope)
        ) {
          context.report({ node, messageId: "sharedWaiter" });
        }
      },
    };
  },
});
