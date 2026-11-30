import { Predicate } from "effect";
import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { calleeName, walkAst } from "../test-ast-utils.ts";

interface ArgumentScan {
  readonly anchored: boolean;
  readonly strings: Array<string>;
}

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

  return { anchored: isAnchored, strings };
}

export const noSourceTextAssertionsRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow tests that read repository source files to assert on their text.",
    },
    schema: [],
    messages: {
      sourceText:
        "This test reads repository source files to assert on their text. Source-grepping tests break on formatting and miss equivalent syntax. Fix: move the check into an Oxlint rule under `tools/oxlint/` or `no-restricted-imports`.",
    },
  },
  createOnce(context) {
    const anchored = new Set<string>();

    return {
      Program() {
        anchored.clear();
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

        if (found.anchored) {
          anchored.add(node.id.name);
        }
      },
      CallExpression(node) {
        if (isFileSystemRead(node.callee)) {
          const found = scanArguments(node.arguments, anchored);

          if (found.strings.some((value) => fixtureExtension.test(value))) {
            return;
          }

          const name = calleeName(node.callee);
          const isDirectoryListing = name?.startsWith("readdir") ?? false;

          if (
            (found.anchored && !isDirectoryListing) ||
            found.strings.some((value) => sourceExtension.test(value))
          ) {
            context.report({ node, messageId: "sourceText" });
          }

          return;
        }

        const name = calleeName(node.callee);

        if (name != null && execCalls.has(name)) {
          const found = scanArguments(node.arguments, anchored);

          if (found.strings.some((value) => gitListFiles.test(value))) {
            context.report({ node, messageId: "sourceText" });
          }
        }
      },
    };
  },
});
