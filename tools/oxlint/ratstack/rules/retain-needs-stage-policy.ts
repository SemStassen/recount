import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree, Scope } from "vite-plus/lint/plugins";

import {
  resolveImportIdentity,
  staticMemberPropertyName,
  unwrapExpression,
} from "../ast-utils.ts";

function isAlchemyRemovalRetain(
  node: ESTree.CallExpression,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  const scope = getScope(node);
  const callee = unwrapExpression(node.callee);
  const direct = resolveImportIdentity(callee, scope, getScope);

  if (
    direct?.name === "retain" &&
    (direct.module === "alchemy/RemovalPolicy" || direct.module === "alchemy")
  ) {
    return true;
  }

  if (callee.type !== "MemberExpression") {
    return false;
  }

  if (staticMemberPropertyName(callee) !== "retain") {
    return false;
  }

  const receiver = unwrapExpression(callee.object);
  const receiverIdentity = resolveImportIdentity(receiver, scope, getScope);

  if (
    (receiverIdentity?.module === "alchemy/RemovalPolicy" &&
      (receiverIdentity.name === null ||
        receiverIdentity.name === "RemovalPolicy")) ||
    (receiverIdentity?.module === "alchemy" &&
      receiverIdentity.name === "RemovalPolicy")
  ) {
    return true;
  }

  if (receiver.type !== "MemberExpression") {
    return false;
  }

  if (staticMemberPropertyName(receiver) !== "RemovalPolicy") {
    return false;
  }

  const namespaceIdentity = resolveImportIdentity(
    receiver.object,
    scope,
    getScope
  );

  return (
    namespaceIdentity?.module === "alchemy" && namespaceIdentity.name === null
  );
}

export const retainNeedsStagePolicyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an explicit stage policy when calling Alchemy RemovalPolicy.retain.",
    },
    schema: [],
    messages: {
      policy:
        "This `retain()` call has no stage policy. Unconditional retention leaves non-production stages orphaned when destroyed. Fix: pass `stage === productionStage` or `Alchemy.Stage.pipe(Effect.map((stage) => stage === productionStage))`.",
    },
  },
  createOnce(context) {
    const getScope = (node: ESTree.Node) => context.sourceCode.getScope(node);

    return {
      CallExpression(node) {
        if (
          node.arguments.length === 0 &&
          isAlchemyRemovalRetain(node, getScope)
        ) {
          context.report({ node, messageId: "policy" });
        }
      },
    };
  },
});
