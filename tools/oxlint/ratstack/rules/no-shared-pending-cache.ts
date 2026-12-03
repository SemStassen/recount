import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree, Scope } from "vite-plus/lint/plugins";

import {
  isEffectModuleCall,
  resolveImportIdentity,
  unwrapExpression,
} from "../ast-utils.ts";

type FunctionThunk = ESTree.ArrowFunctionExpression | ESTree.Function;

const cacheConstructors = [
  "cached",
  "cachedFunction",
  "cachedInvalidateWithTTL",
  "cachedWithTTL",
] as const;

function isAlchemyModule(moduleName: string): boolean {
  return (
    moduleName === "alchemy" ||
    moduleName.startsWith("alchemy/") ||
    moduleName.startsWith("@alchemy.run/")
  );
}

function isInitializationCall(
  node: ESTree.CallExpression,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  const scope = getScope(node);
  const callee = unwrapExpression(node.callee);
  const direct = resolveImportIdentity(callee, scope, getScope);

  if (direct !== null) {
    return direct.module === "effect/Layer" || isAlchemyModule(direct.module);
  }

  if (callee.type === "CallExpression") {
    const inner = unwrapExpression(callee.callee);

    if (inner.type === "MemberExpression") {
      const owner = resolveImportIdentity(inner.object, scope, getScope);

      if (
        (owner?.module === "effect" && owner.name === "Context") ||
        (owner?.module === "effect/Context" && owner.name === null)
      ) {
        return true;
      }
    }
  }

  if (callee.type !== "MemberExpression") {
    return false;
  }

  const owner = resolveImportIdentity(callee.object, scope, getScope);

  return (
    owner !== null &&
    ((owner.module === "effect" && owner.name === "Layer") ||
      owner.module === "effect/Layer" ||
      isAlchemyModule(owner.module))
  );
}

function isFetchFunction(node: FunctionThunk): boolean {
  const { parent } = node;

  return (
    (node.type === "FunctionDeclaration" && node.id?.name === "fetch") ||
    (parent.type === "VariableDeclarator" &&
      parent.id.type === "Identifier" &&
      parent.id.name === "fetch") ||
    (parent.type === "Property" &&
      parent.key.type === "Identifier" &&
      parent.key.name === "fetch")
  );
}

function isEffectFnCall(
  call: ESTree.CallExpression,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  const scope = getScope(call);

  if (
    isEffectModuleCall(call, "fn", scope, getScope) ||
    isEffectModuleCall(call, "fnUntraced", scope, getScope)
  ) {
    return true;
  }

  return (
    call.callee.type === "CallExpression" &&
    isEffectModuleCall(call.callee, "fn", getScope(call.callee), getScope)
  );
}

function isEffectGenThunk(
  node: FunctionThunk,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  const { parent } = node;

  return (
    parent.type === "CallExpression" &&
    isEffectModuleCall(parent, "gen", getScope(parent), getScope)
  );
}

function isEffectFnBody(
  node: FunctionThunk,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  const call = node.parent;

  return call.type === "CallExpression" && isEffectFnCall(call, getScope);
}

function isSharedConstruction(
  node: ESTree.Node,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  let current: ESTree.Node | null = node.parent;

  while (current !== null) {
    if (
      current.type === "CallExpression" &&
      isInitializationCall(current, getScope)
    ) {
      return true;
    }

    if (
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression" ||
      current.type === "ArrowFunctionExpression"
    ) {
      if (isEffectFnBody(current, getScope)) {
        return false;
      }

      if (!isEffectGenThunk(current, getScope)) {
        if (isFetchFunction(current)) {
          return false;
        }

        const scope = getScope(current);

        if (scope.upper?.type !== "module" && scope.upper?.type !== "global") {
          return false;
        }
      }
    }

    current = current.parent;
  }

  return true;
}

export const noSharedPendingCacheRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep pending request work out of shared initialization caches.",
    },
    schema: [],
    messages: {
      pendingCache:
        "Effect.cached* at shared initialization scope shares pending work across requests. One caller's interruption or failure then reaches every other caller waiting on it. Fix: move the cache inside the request scope, or cache only completed values at startup.",
    },
  },
  createOnce(context) {
    const getScope = (node: ESTree.Node) => context.sourceCode.getScope(node);

    return {
      CallExpression(node) {
        const scope = getScope(node);

        const isCacheCall = cacheConstructors.some((name) =>
          isEffectModuleCall(node, name, scope, getScope)
        );

        if (isCacheCall && isSharedConstruction(node, getScope)) {
          context.report({ node, messageId: "pendingCache" });
        }
      },
    };
  },
});
