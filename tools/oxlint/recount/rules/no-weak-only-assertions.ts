import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { calleeName, readExpect, walkAst } from "../test-ast-utils.ts";

interface TestFrame {
  readonly node: ESTree.CallExpression;
  strong: number;
  weak: number;
}

const testCallees = new Set(["it", "test"]);

const testModifiers = new Set([
  "concurrent",
  "each",
  "effect",
  "fails",
  "live",
  "only",
  "prop",
  "scoped",
  "scopedLive",
  "skip",
]);

const presenceMatchers = new Set(["toBeDefined"]);

const truthyMatchers = new Set(["toBeTruthy"]);

const weakNegatedMatchers = new Set([
  "toBeUndefined",
  "toThrow",
  "toThrowError",
]);

const validatorCallPattern = /decode|encode|validate|parse|assert/iu;

const throwingQueryPattern = /^(?:get|find)(?:All)?By/u;

const customAssertionHelperPattern = /^(?:expect|assert|check|verify)[A-Z_]/u;

function isTestCall(node: ESTree.CallExpression): boolean {
  let current: ESTree.Node =
    node.callee.type === "CallExpression" ? node.callee.callee : node.callee;

  while (current.type === "MemberExpression") {
    if (current.computed || current.property.type !== "Identifier") {
      return false;
    }

    if (!testModifiers.has(current.property.name)) {
      return false;
    }

    current = current.object;
  }

  return current.type === "Identifier" && testCallees.has(current.name);
}

function hasTestCallback(node: ESTree.CallExpression): boolean {
  const last = node.arguments.at(-1);

  return (
    last?.type === "ArrowFunctionExpression" ||
    last?.type === "FunctionExpression"
  );
}

function callsValidator(node: ESTree.Node | undefined): boolean {
  let hasValidator = false;
  walkAst(node, (child) => {
    if (child.type !== "CallExpression") {
      return;
    }

    const name = calleeName(child.callee);

    if (name != null && validatorCallPattern.test(name)) {
      hasValidator = true;
    }
  });

  return hasValidator;
}

function isBareValue(node: ESTree.Node | undefined): boolean {
  return (
    node?.type === "Identifier" ||
    node?.type === "MemberExpression" ||
    node?.type === "ChainExpression"
  );
}

function isThrowingQuery(node: ESTree.Node | undefined): boolean {
  const current = node?.type === "AwaitExpression" ? node.argument : node;

  if (current?.type !== "CallExpression") {
    return false;
  }

  const name = calleeName(current.callee);

  return name != null && throwingQueryPattern.test(name);
}

function classifyAssertion(node: ESTree.CallExpression): boolean | undefined {
  const expectation = readExpect(node);

  if (expectation != null) {
    if (isThrowingQuery(expectation.subject)) {
      return true;
    }

    if (
      expectation.subject?.type === "UnaryExpression" &&
      expectation.subject.operator === "typeof" &&
      expectation.matcher === "toBe"
    ) {
      return false;
    }

    if (expectation.isNegated && expectation.matcher.startsWith("toThrow")) {
      return callsValidator(expectation.subject);
    }

    if (expectation.isNegated) {
      return !weakNegatedMatchers.has(expectation.matcher);
    }

    if (expectation.matcher === "toHaveProperty") {
      return expectation.args.length > 1;
    }

    if (truthyMatchers.has(expectation.matcher)) {
      return !isBareValue(expectation.subject);
    }

    return !presenceMatchers.has(expectation.matcher);
  }

  const name = calleeName(node.callee);

  if (name != null && customAssertionHelperPattern.test(name)) {
    return true;
  }

  return undefined;
}

export const noWeakOnlyAssertionsRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow tests whose only assertions check existence or non-throwing.",
    },
    schema: [],
    messages: {
      weakOnly:
        "This test only checks that a value exists or did not throw. Presence-only checks pass even when the code returns the wrong value. Fix: assert the concrete value or state with `toStrictEqual` or `toBe`, or delete the test.",
    },
  },
  createOnce(context) {
    const frames: Array<TestFrame> = [];

    return {
      Program() {
        frames.length = 0;
      },
      CallExpression(node) {
        if (isTestCall(node) && hasTestCallback(node)) {
          frames.push({ node, strong: 0, weak: 0 });

          return;
        }

        const frame = frames.at(-1);

        if (frame == null) {
          return;
        }

        const verdict = classifyAssertion(node);

        if (verdict === true) {
          frame.strong += 1;
        } else if (verdict === false) {
          frame.weak += 1;
        }
      },
      "CallExpression:exit"(node) {
        const frame = frames.at(-1);

        if (frame?.node !== node) {
          return;
        }

        frames.pop();

        const isTypeLevel = context.sourceCode
          .getCommentsInside(node)
          .some((comment) => comment.value.includes("@ts-expect-error"));

        if (frame.weak > 0 && frame.strong === 0 && !isTypeLevel) {
          context.report({ node, messageId: "weakOnly" });
        }
      },
    };
  },
});
