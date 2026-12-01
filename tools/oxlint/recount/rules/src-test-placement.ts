import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { importedFile, owner } from "./import-ownership.ts";
import type { Owner } from "./import-ownership.ts";

const srcTestFilePattern = /^src\/.+\.test\.tsx?$/u;

const stripExtension = (file: string): string => file.replace(/\.tsx?$/u, "");

const expectedSubject = (file: string): string =>
  file.replace(/\.test\.tsx?$/u, "");

export const srcTestPlacementRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep tests in `src/` strictly for single-file unit tests matching `<filename>.test.ts(x)`; put all other tests in `tests/`.",
    },
    schema: [],
    messages: {
      extraSrcImport:
        "This test in `src/` imports another source module (`{{specifier}}`) besides its matching sibling `{{expected}}`. Tests in `src/` only exercise one file so multi-file tests live together in `tests/`. Fix: move this test to the package's `tests/` directory, grouped by capability.",
      missingSubject:
        "This test in `src/` does not import its matching sibling module `{{expected}}`. Tests in `src/` only live beside the single file they exercise. Fix: move this test to the package's `tests/` directory, or rename it to match the single file it tests.",
    },
  },
  createOnce(context) {
    let source: Owner | undefined;
    let subject = "";
    let hasSubjectImport = false;
    let hasExtraImport = false;

    const checkImport = (node: ESTree.ImportDeclaration) => {
      if (source === undefined) {
        return;
      }

      const specifier = node.source.value;
      const target = owner(importedFile(context.filename, specifier));

      if (
        target === undefined ||
        target.kind !== source.kind ||
        target.name !== source.name ||
        !target.file.startsWith("src/")
      ) {
        return;
      }

      if (stripExtension(target.file) === subject) {
        hasSubjectImport = true;

        return;
      }

      hasExtraImport = true;
      context.report({
        node: node.source,
        messageId: "extraSrcImport",
        data: { specifier, expected: subject },
      });
    };

    return {
      before() {
        source = owner(context.filename);
        hasSubjectImport = false;
        hasExtraImport = false;

        if (source === undefined || !srcTestFilePattern.test(source.file)) {
          return false;
        }

        subject = expectedSubject(source.file);

        return true;
      },
      ImportDeclaration: checkImport,
      "Program:exit"(program) {
        if (!hasSubjectImport && !hasExtraImport) {
          context.report({
            node: program,
            messageId: "missingSubject",
            data: { expected: subject },
          });
        }
      },
    };
  },
});
