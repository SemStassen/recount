import { Predicate } from "effect";
import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { calleeName, readExpect, walkAst } from "../test-ast-utils.ts";
import type { ExpectCall } from "../test-ast-utils.ts";

interface TestFrame {
  readonly node: ESTree.CallExpression;
  strong: number;
  weak: number;
}

interface ArgumentScan {
  readonly isAnchored: boolean;
  readonly strings: Array<string>;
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

const readCalls = new Set([
  "file",
  "glob",
  "globSync",
  "readdir",
  "readdirSync",
  "readFile",
  "readFileSync",
]);

const fileSystemObjects = new Set(["Bun", "fs", "fsp", "promises"]);

const execCalls = new Set(["execFileSync", "execSync", "spawnSync"]);

const sourceExtension = /\.(?:m?[jt]sx?|rs|swift|mdx?|css)$/u;

const fixtureExtension = /\.(?:json|sql|txt|csv|ndjson|bin|gz)$/u;

const fixturesPath = /fixtures/u;

const gitListFiles = /\bls-files\b/u;

const rawImportQuery = /(?:\?raw\b|^raw$)/u;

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

function isStrongExpectation(expectation: ExpectCall): boolean {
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

function isFileSystemRead(callee: ESTree.Node): boolean {
  if (callee.type === "Identifier") {
    return readCalls.has(callee.name) && callee.name !== "file";
  }

  if (
    callee.type !== "MemberExpression" ||
    callee.computed ||
    callee.property.type !== "Identifier" ||
    !readCalls.has(callee.property.name)
  ) {
    return false;
  }

  if (callee.object.type === "MetaProperty") {
    return true;
  }

  return (
    callee.object.type === "Identifier" &&
    fileSystemObjects.has(callee.object.name)
  );
}

function scanArguments(
  nodes: ReadonlyArray<ESTree.Node>,
  anchored: ReadonlySet<string>
): ArgumentScan {
  const strings: Array<string> = [];
  let isAnchored = false;

  const visit = (child: ESTree.Node): void => {
    if (child.type === "Literal" && Predicate.isString(child.value)) {
      strings.push(child.value);
    } else if (child.type === "TemplateElement") {
      strings.push(child.value.cooked ?? "");
    } else if (child.type === "MetaProperty") {
      isAnchored = true;
    } else if (
      child.type === "Identifier" &&
      (child.name === "__dirname" || anchored.has(child.name))
    ) {
      isAnchored = true;
    }
  };

  for (const node of nodes) {
    walkAst(node, visit);
  }

  return { isAnchored, strings };
}

function isMetaGlob(callee: ESTree.Node): boolean {
  return (
    callee.type === "MemberExpression" && callee.object.type === "MetaProperty"
  );
}

function isSourceTextRead(
  node: ESTree.CallExpression,
  anchored: ReadonlySet<string>
): boolean {
  if (isFileSystemRead(node.callee)) {
    const found = scanArguments(node.arguments, anchored);

    if (found.strings.some((value) => fixtureExtension.test(value))) {
      return false;
    }

    if (isMetaGlob(node.callee)) {
      return found.strings.some((value) => rawImportQuery.test(value));
    }

    const name = calleeName(node.callee);
    const isDirectoryListing = name?.startsWith("readdir") ?? false;

    return (
      (found.isAnchored && !isDirectoryListing) ||
      found.strings.some((value) => sourceExtension.test(value))
    );
  }

  const name = calleeName(node.callee);

  if (name != null && execCalls.has(name)) {
    const found = scanArguments(node.arguments, anchored);

    return found.strings.some((value) => gitListFiles.test(value));
  }

  return false;
}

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

function isClassnameAssertion(expectation: ExpectCall): boolean {
  const isRootClass =
    expectation.matcher === "toHaveClass" &&
    isDocumentRoot(expectation.subject);

  return (
    (expectation.matcher === "toHaveClass" && !isRootClass) ||
    isClassRead(expectation.subject)
  );
}

export const testQualityRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Enforce test quality: disallow weak-only assertions, source-text reads, and CSS class list assertions.",
    },
    schema: [],
    messages: {
      weakOnly:
        "This test only checks that a value exists or did not throw. Presence-only checks pass even when the code returns the wrong value. Fix: assert the concrete value or state with `toStrictEqual` or `toBe`, or delete the test.",
      sourceText:
        "This test reads repository source files to assert on their text. Source-grepping tests break on formatting and miss equivalent syntax. Fix: move the check into an Oxlint rule under `tools/oxlint/` or `no-restricted-imports`.",
      classname:
        "This test asserts on an element's CSS class list. Class assertions pin styling instead of behavior and break on restyles. Fix: assert user-observable role, text, `aria-*`, or `data-*` attributes instead.",
    },
  },
  createOnce(context) {
    const frames: Array<TestFrame> = [];
    const anchored = new Set<string>();

    return {
      before() {
        frames.length = 0;
        anchored.clear();

        return true;
      },
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier" || node.init == null) {
          return;
        }

        const found = scanArguments([node.init], new Set());

        if (
          found.strings.some(
            (value) => fixtureExtension.test(value) || fixturesPath.test(value)
          )
        ) {
          return;
        }

        if (found.isAnchored) {
          anchored.add(node.id.name);
        }
      },
      CallExpression(node) {
        if (isTestCall(node) && hasTestCallback(node)) {
          frames.push({ node, strong: 0, weak: 0 });

          return;
        }

        const frame = frames.at(-1);
        const expectation = readExpect(node);

        if (expectation != null) {
          if (isClassnameAssertion(expectation)) {
            context.report({ node, messageId: "classname" });
          }

          if (frame != null) {
            if (isStrongExpectation(expectation)) {
              frame.strong += 1;
            } else {
              frame.weak += 1;
            }
          }

          return;
        }

        if (isSourceTextRead(node, anchored)) {
          context.report({ node, messageId: "sourceText" });

          return;
        }

        if (frame != null) {
          const name = calleeName(node.callee);

          if (name != null && customAssertionHelperPattern.test(name)) {
            frame.strong += 1;
          }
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
