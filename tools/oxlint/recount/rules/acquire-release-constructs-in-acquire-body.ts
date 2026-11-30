import { defineRule } from "vite-plus/lint/plugins";
import type { Definition, ESTree, Scope } from "vite-plus/lint/plugins";

import {
  findVariable,
  isEffectModuleCall,
  unwrapExpression,
} from "../ast-utils.ts";

type FunctionThunk = ESTree.ArrowFunctionExpression | ESTree.Function;

function isNodeWithin(node: ESTree.Node, ancestor: ESTree.Node): boolean {
  let current: ESTree.Node | null = node;

  while (current !== null) {
    if (current === ancestor) {
      return true;
    }

    current = current.parent;
  }

  return false;
}

function isCapturedValue(
  expression: ESTree.Expression,
  thunk: FunctionThunk,
  getScope: (node: ESTree.Node) => Scope,
  seen = new Set<Definition["node"]>()
): boolean {
  const value = unwrapExpression(expression);

  if (value.type === "ThisExpression") {
    return true;
  }

  if (value.type === "MemberExpression") {
    if (value.object.type === "ThisExpression") {
      return true;
    }

    return isCapturedValue(value.object, thunk, getScope, seen);
  }

  if (value.type !== "Identifier") {
    return false;
  }

  const definition = findVariable(value.name, getScope(value))?.defs[0];

  if (definition === undefined) {
    return true;
  }

  if (seen.has(definition.node)) {
    return false;
  }

  seen.add(definition.node);

  if (!isNodeWithin(definition.node, thunk)) {
    return true;
  }

  if (definition.node.type === "VariableDeclarator") {
    return definition.node.init === null
      ? false
      : isCapturedValue(definition.node.init, thunk, getScope, seen);
  }

  const defaultedParameter = thunk.params.find(
    (parameter): parameter is ESTree.AssignmentPattern =>
      parameter.type === "AssignmentPattern" &&
      parameter.left.type === "Identifier" &&
      parameter.left.name === value.name
  );

  return defaultedParameter === undefined
    ? false
    : isCapturedValue(defaultedParameter.right, thunk, getScope, seen);
}

function returnsCapturedHandle(
  node: ESTree.Expression,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  const expression = unwrapExpression(node);

  if (
    expression.type !== "CallExpression" ||
    !isEffectModuleCall(expression, "sync", getScope(expression), getScope)
  ) {
    return false;
  }

  const [argument] = expression.arguments;

  if (argument === undefined || argument.type === "SpreadElement") {
    return false;
  }

  const thunk = unwrapExpression(argument);

  if (
    (thunk.type !== "ArrowFunctionExpression" &&
      thunk.type !== "FunctionExpression") ||
    thunk.body === null
  ) {
    return false;
  }

  if (thunk.body.type !== "BlockStatement") {
    return isCapturedValue(thunk.body, thunk, getScope);
  }

  const hasAcquireStatement = thunk.body.body.some(
    (statement) =>
      statement.type !== "VariableDeclaration" &&
      statement.type !== "ReturnStatement"
  );

  if (hasAcquireStatement) {
    return false;
  }

  const returns = thunk.body.body.filter(
    (statement): statement is ESTree.ReturnStatement =>
      statement.type === "ReturnStatement"
  );

  const [returned] = returns;

  return (
    returns.length === 1 &&
    returned?.argument != null &&
    isCapturedValue(returned.argument, thunk, getScope)
  );
}

export const acquireReleaseConstructsInAcquireBodyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Construct a resource inside the Effect.acquireRelease acquire Effect, not before it.",
    },
    schema: [],
    messages: {
      eagerAcquire:
        "This acquire returns a resource built before acquire runs. An interruption before acquire leaks the resource because release never sees it. Fix: build the resource inside acquire, such as `Effect.sync(() => new Pool(options))` or `Effect.tryPromise(...)`.",
    },
  },
  createOnce(context) {
    const getScope = (node: ESTree.Node) => context.sourceCode.getScope(node);

    return {
      CallExpression(node) {
        if (
          !isEffectModuleCall(node, "acquireRelease", getScope(node), getScope)
        ) {
          return;
        }

        const [acquire] = node.arguments;

        if (acquire === undefined || acquire.type === "SpreadElement") {
          return;
        }

        const expression = unwrapExpression(acquire);

        const isSucceed =
          expression.type === "CallExpression" &&
          isEffectModuleCall(
            expression,
            "succeed",
            getScope(expression),
            getScope
          );

        if (isSucceed || returnsCapturedHandle(expression, getScope)) {
          context.report({ node: acquire, messageId: "eagerAcquire" });
        }
      },
    };
  },
});
