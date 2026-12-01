import { Predicate } from "effect";
import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree, SourceCode } from "vite-plus/lint/plugins";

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
  "skipIf",
  "runIf",
]);

const weakNegatedMatchers = new Set([
  "toBeUndefined",
  "toThrow",
  "toThrowError",
]);

const validatorCallPattern = /decode|encode|validate|parse|assert/iu;

const throwingQueryPattern =
  /^(?:get|find)(?:All)?By(?:AltText|DisplayValue|LabelText|PlaceholderText|Role|TestId|Text|Title)$/u;

const customAssertionHelperPattern = /^(?:expect|assert|check|verify)[A-Z_]/u;

const readCalls = new Set([
  "file",
  "glob",
  "globSync",
  "readdir",
  "readdirSync",
  "readFile",
  "readFileSync",
  "readFileString",
]);

const fileSystemObjects = new Set([
  "Bun",
  "fileSystem",
  "fs",
  "fsp",
  "promises",
]);

const shellCalls = new Set(["exec", "execSync"]);

const executableCalls = new Set([
  "execFile",
  "execFileSync",
  "spawn",
  "spawnSync",
]);

const sourceExtension = /\.(?:m?[jt]sx?|rs|swift|mdx?|css)$/u;

const fixtureExtension = /\.(?:json|sql|txt|csv|ndjson|bin|gz)$/u;

const fixturesPath = /fixtures/u;

const gitListFiles = /^\s*git\s+ls-files(?:\s|$)/u;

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
  return node.arguments.some(
    (argument) =>
      argument.type === "ArrowFunctionExpression" ||
      argument.type === "FunctionExpression"
  );
}

function callsValidator(
  sourceCode: SourceCode,
  node: ESTree.Node | undefined
): boolean {
  let hasValidator = false;
  walkAst(sourceCode, node, (child) => {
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

const comparisonOperators = new Set([
  "===",
  "!==",
  "==",
  "!=",
  "<",
  "<=",
  ">",
  ">=",
  "in",
  "instanceof",
]);

function isBooleanExpression(node: ESTree.Node | null | undefined): boolean {
  if (node?.type === "BinaryExpression") {
    return comparisonOperators.has(node.operator);
  }

  return (
    (node?.type === "UnaryExpression" && node.operator === "!") ||
    (node?.type === "Literal" && Predicate.isBoolean(node.value))
  );
}

function bindingDefinition(sourceCode: SourceCode, node: ESTree.Node) {
  return sourceCode
    .getScope(node)
    .references.find((reference) => reference.identifier === node)?.resolved
    ?.defs[0];
}

function isBooleanAssertion(
  sourceCode: SourceCode,
  node: ESTree.Node | undefined
): boolean {
  if (node?.type !== "Identifier") {
    return isBooleanExpression(node);
  }

  const definition = bindingDefinition(sourceCode, node);

  return (
    definition?.parent?.type === "VariableDeclaration" &&
    definition.parent.kind === "const" &&
    definition.node.type === "VariableDeclarator" &&
    definition.node.id === definition.name &&
    isBooleanExpression(definition.node.init)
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

function isStrongExpectation(
  sourceCode: SourceCode,
  expectation: ExpectCall
): boolean {
  if (isThrowingQuery(expectation.subject)) {
    return true;
  }

  if (
    expectation.subject?.type === "UnaryExpression" &&
    expectation.subject.operator === "typeof"
  ) {
    return false;
  }

  if (expectation.isNegated && expectation.matcher.startsWith("toThrow")) {
    return callsValidator(sourceCode, expectation.subject);
  }

  if (expectation.isNegated) {
    return !weakNegatedMatchers.has(expectation.matcher);
  }

  if (expectation.matcher === "toHaveProperty") {
    return expectation.args.length > 1;
  }

  if (expectation.matcher === "toBeTruthy") {
    return isBooleanAssertion(sourceCode, expectation.subject);
  }

  return expectation.matcher !== "toBeDefined";
}

const assertMatchers = new Map([
  ["isDefined", "toBeDefined"],
  ["exists", "toBeDefined"],
  ["property", "toBeDefined"],
  ["typeOf", "toBeDefined"],
  ["ok", "toBeTruthy"],
  ["isOk", "toBeTruthy"],
  ["doesNotThrow", "toThrow"],
]);

function readAssert(
  sourceCode: SourceCode,
  node: ESTree.CallExpression
): ExpectCall | undefined {
  const { callee } = node;

  if (
    callee.type !== "MemberExpression" ||
    callee.computed ||
    callee.property.type !== "Identifier" ||
    callee.object.type !== "Identifier"
  ) {
    return undefined;
  }

  const definition = bindingDefinition(sourceCode, callee.object);

  if (
    definition?.node.type !== "ImportSpecifier" ||
    definition.node.imported.type !== "Identifier" ||
    definition.node.imported.name !== "assert" ||
    definition.parent?.type !== "ImportDeclaration" ||
    definition.parent.source.value !== "@effect/vitest"
  ) {
    return undefined;
  }

  const [subject, ...args] = node.arguments;
  const method = callee.property.name;

  return {
    subject,
    args,
    matcher: assertMatchers.get(method) ?? method,
    isNegated: method === "doesNotThrow",
  };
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
  sourceCode: SourceCode,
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
    walkAst(sourceCode, node, visit);
  }

  return { isAnchored, strings };
}

function isMetaGlob(callee: ESTree.Node): boolean {
  return (
    callee.type === "MemberExpression" && callee.object.type === "MetaProperty"
  );
}

function runsGitListFiles(node: ESTree.CallExpression): boolean {
  const name = calleeName(node.callee);
  const [command, args] = node.arguments;

  if (
    name == null ||
    command?.type !== "Literal" ||
    !Predicate.isString(command.value)
  ) {
    return false;
  }

  if (shellCalls.has(name)) {
    return gitListFiles.test(command.value);
  }

  const subcommand =
    args?.type === "ArrayExpression" ? args.elements[0] : undefined;

  return (
    executableCalls.has(name) &&
    command.value === "git" &&
    subcommand?.type === "Literal" &&
    subcommand.value === "ls-files"
  );
}

function isSourceTextRead(
  sourceCode: SourceCode,
  node: ESTree.CallExpression,
  anchored: ReadonlySet<string>
): boolean {
  if (isFileSystemRead(node.callee)) {
    const found = scanArguments(sourceCode, node.arguments, anchored);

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

  return runsGitListFiles(node);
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

function classReceiver(node: ESTree.Node | undefined): ESTree.Node | undefined {
  if (
    node?.type === "MemberExpression" &&
    !node.computed &&
    node.property.type === "Identifier" &&
    node.property.name === "className"
  ) {
    return node.object;
  }

  if (
    node?.type !== "CallExpression" ||
    node.callee.type !== "MemberExpression"
  ) {
    return undefined;
  }

  const { callee } = node;
  const name = calleeName(callee);
  const [firstArg] = node.arguments;

  if (
    name === "getAttribute" &&
    firstArg?.type === "Literal" &&
    firstArg.value === "class"
  ) {
    return callee.object;
  }

  const receiver = callee.object;

  if (
    name === "contains" &&
    receiver.type === "MemberExpression" &&
    calleeName(receiver) === "classList"
  ) {
    return receiver.object;
  }

  return undefined;
}

function isClassnameAssertion(expectation: ExpectCall): boolean {
  const receiver =
    expectation.matcher === "toHaveClass"
      ? expectation.subject
      : classReceiver(expectation.subject);

  return receiver != null && !isDocumentRoot(receiver);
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

    function checkRawImport(source: ESTree.Node): void {
      if (
        source.type === "Literal" &&
        Predicate.isString(source.value) &&
        rawImportQuery.test(source.value)
      ) {
        context.report({ node: source, messageId: "sourceText" });
      }
    }

    return {
      before() {
        frames.length = 0;
        anchored.clear();

        return true;
      },
      ImportDeclaration(node) {
        checkRawImport(node.source);
      },
      ImportExpression(node) {
        checkRawImport(node.source);
      },
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier" || node.init == null) {
          return;
        }

        const found = scanArguments(context.sourceCode, [node.init], new Set());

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

        const expectation =
          readExpect(node) ?? readAssert(context.sourceCode, node);

        if (expectation != null) {
          if (isClassnameAssertion(expectation)) {
            context.report({ node, messageId: "classname" });
          }

          if (frame != null) {
            if (isStrongExpectation(context.sourceCode, expectation)) {
              frame.strong += 1;
            } else {
              frame.weak += 1;
            }
          }

          return;
        }

        if (isSourceTextRead(context.sourceCode, node, anchored)) {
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
