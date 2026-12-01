import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall, withoutPipe } from "../ast-utils.ts";

type FunctionNode = Extract<ESTree.Node, { generator: boolean }>;

function returnedExpression(node: FunctionNode) {
  if (node.body?.type !== "BlockStatement") {
    return node.body;
  }

  const [statement, ...rest] = node.body.body;

  if (rest.length === 0 && statement?.type === "ReturnStatement") {
    return statement.argument;
  }

  return null;
}

/** Inline callbacks, such as `it.effect(() => Effect.gen(...))`, keep their arrow. */
function isNamedFunction(node: FunctionNode) {
  return (
    node.type === "FunctionDeclaration" ||
    node.parent.type === "VariableDeclarator" ||
    node.parent.type === "PropertyDefinition" ||
    node.parent.type === "MethodDefinition" ||
    (node.parent.type === "Property" && node.parent.value === node)
  );
}

// `Effect.fn("Name.op")(function* () {...})` or `Effect.fnUntraced(function* () {...})`.
function isEffectFnBody(node: ESTree.Function): boolean {
  const { parent } = node;

  if (parent.type !== "CallExpression" || parent.arguments[0] !== node) {
    return false;
  }

  const { callee } = parent;

  return (
    (callee.type === "CallExpression" && isEffectCall(callee, "fn")) ||
    isEffectCall(parent, "fnUntraced")
  );
}

function isInlineFunction(node: ESTree.Node): boolean {
  return (
    node.type === "ArrowFunctionExpression" ||
    node.type === "FunctionExpression"
  );
}

/** Success-channel steps a generator expresses as plain statements; error-channel operators have no generator form. */
const successSteps = new Set([
  "andThen",
  "filterOrElse",
  "filterOrFail",
  "flatMap",
  "map",
  "tap",
]);

function isLogicStep(node: ESTree.Node): boolean {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.object.type === "Identifier" &&
    node.callee.object.name === "Effect" &&
    node.callee.property.type === "Identifier" &&
    successSteps.has(node.callee.property.name) &&
    node.arguments.some(isInlineFunction)
  );
}

export const effectFnStyleRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Write named Effect functions with Effect.fn/Effect.fnUntraced, pass whole-body wrappers as trailing arguments, and prefer generators over multi-step inline pipes.",
    },
    schema: [],
    messages: {
      effectFn:
        'This named function wraps and returns `Effect.gen`. Plain `Effect.gen` wrappers drop stack frames and span ergonomics. Fix: write `Effect.fn("Name.op")(function* (...) {...})` or `Effect.fnUntraced(function* (...) {...})` and pass `.pipe(...)` steps as trailing arguments.',
      pipeable:
        "This `Effect.fn` body wraps an inner `Effect.gen` with `{{wrapper}}`. Nesting `Effect.gen` inside `Effect.fn` adds indentation and hides function-level combinators. Fix: move the generator statements into `Effect.fn` and pass `{{wrapper}}` as a trailing argument.",
      generator:
        "This pipe chains {{count}} Effect steps with inline callbacks. Long callback pipes obscure control flow and intermediate bindings. Fix: write the body with `Effect.gen` or `Effect.fn`, and keep pipes for short operators like `Effect.orDie` or `Effect.withSpan`.",
    },
  },
  createOnce(context) {
    const checkNamedFunction = (node: FunctionNode) => {
      if (node.generator || !isNamedFunction(node)) {
        return;
      }

      const effect = withoutPipe(returnedExpression(node));

      if (effect?.type === "CallExpression" && isEffectCall(effect, "gen")) {
        context.report({ node, messageId: "effectFn" });
      }
    };

    return {
      ArrowFunctionExpression: checkNamedFunction,
      FunctionDeclaration: checkNamedFunction,
      FunctionExpression(node) {
        checkNamedFunction(node);

        if (!node.generator || !isEffectFnBody(node)) {
          return;
        }

        const [statement, ...rest] = node.body?.body ?? [];

        if (
          rest.length > 0 ||
          statement?.type !== "ReturnStatement" ||
          statement.argument?.type !== "YieldExpression" ||
          !statement.argument.delegate
        ) {
          return;
        }

        const wrapper = statement.argument.argument;

        const [effect, ...otherArguments] =
          wrapper?.type === "CallExpression" ? wrapper.arguments : [];

        if (
          wrapper?.type === "CallExpression" &&
          otherArguments.length === 0 &&
          effect?.type === "CallExpression" &&
          isEffectCall(effect, "gen")
        ) {
          context.report({
            node: wrapper,
            messageId: "pipeable",
            data: { wrapper: context.sourceCode.getText(wrapper.callee) },
          });
        }
      },
      CallExpression(node) {
        if (
          node.callee.type !== "MemberExpression" ||
          node.callee.computed ||
          node.callee.property.type !== "Identifier" ||
          node.callee.property.name !== "pipe"
        ) {
          return;
        }

        const count = node.arguments.filter(isLogicStep).length;

        if (count >= 2) {
          context.report({
            node,
            messageId: "generator",
            data: { count: String(count) },
          });
        }
      },
    };
  },
});
