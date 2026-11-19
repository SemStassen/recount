import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { owner } from "./import-ownership.ts";

function kebabCase(name: string): string {
  return name
    .replaceAll(/(?<lower>[a-z0-9])(?<upper>[A-Z])/gu, "$<lower>-$<upper>")
    .replaceAll(/(?<upper>[A-Z])(?<word>[A-Z][a-z])/gu, "$<upper>-$<word>")
    .toLowerCase();
}

// The app-ui path under src/, for files this rule names. Routes are named by their URL, tests by
// their subject, and `name.kind.ts` files (stylex, adapters) by the module they serve.
function namedFile(filename: string): string | undefined {
  const source = owner(filename);

  if (source?.name !== "app-ui" || !source.file.startsWith("src/")) {
    return undefined;
  }

  const file = source.file.slice("src/".length);
  const base = file.split("/").at(-1) ?? "";

  if (file.startsWith("routes/") || /\..+\.tsx?$/u.test(base)) {
    return undefined;
  }

  return file;
}

function bindingNames(pattern: ESTree.BindingPattern): Array<string> {
  if (pattern.type === "Identifier") {
    return [pattern.name];
  }

  if (pattern.type === "AssignmentPattern") {
    return bindingNames(pattern.left);
  }

  if (pattern.type === "ObjectPattern") {
    return pattern.properties.flatMap((property) =>
      bindingNames(
        property.type === "RestElement" ? property.argument : property.value
      )
    );
  }

  return pattern.elements.flatMap((element) => {
    if (element === null) {
      return [];
    }

    return bindingNames(
      element.type === "RestElement" ? element.argument : element
    );
  });
}

function exportedNames(program: ESTree.Program) {
  const values: Array<string> = [];
  const types: Array<string> = [];

  for (const statement of program.body) {
    if (statement.type !== "ExportNamedDeclaration") {
      continue;
    }

    const { declaration } = statement;

    if (declaration === null) {
      for (const specifier of statement.specifiers) {
        values.push(
          specifier.exported.type === "Identifier"
            ? specifier.exported.name
            : specifier.exported.value
        );
      }
    } else if (
      declaration.type === "TSTypeAliasDeclaration" ||
      declaration.type === "TSInterfaceDeclaration"
    ) {
      types.push(declaration.id.name);
    } else if (declaration.type === "VariableDeclaration") {
      for (const declarator of declaration.declarations) {
        values.push(...bindingNames(declarator.id));
      }
    } else if (
      (declaration.type === "FunctionDeclaration" ||
        declaration.type === "ClassDeclaration") &&
      declaration.id !== null
    ) {
      values.push(declaration.id.name);
    }
  }

  return { values, types };
}

export const fileNameMatchesExportRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Name an app-ui file after its one export, and keep hooks/ to hooks.",
    },
    schema: [],
    messages: {
      fileName:
        "Name this file `{{expected}}`, after `{{name}}`, its one export, so the file search finds it. A file that also exports the type it builds may take that type's name.",
      hookFile: "Name files in hooks/ `use-….ts`, after the hook they export.",
      notHook:
        "hooks/ holds hooks. Move `{{name}}` to the file that uses it, or to lib/ if several areas share it.",
    },
  },
  createOnce(context) {
    return {
      Program(node) {
        const file = namedFile(context.filename);

        if (file === undefined) {
          return;
        }

        const { values, types } = exportedNames(node);

        if (file.startsWith("hooks/")) {
          if (!file.startsWith("hooks/use-")) {
            context.report({ node, messageId: "hookFile" });
          }

          for (const name of values) {
            if (!name.startsWith("use")) {
              context.report({ node, messageId: "notHook", data: { name } });
            }
          }
        }

        const [name] = values;

        // atoms/ files are named by data kind, so the next query lands beside the first.
        if (
          name === undefined ||
          values.length !== 1 ||
          (file.startsWith("atoms/") && /(?:Query|Mutation|Atom)$/u.test(name))
        ) {
          return;
        }

        const [base, extension] = file.split("/").at(-1)?.split(".") ?? [];
        const expected = kebabCase(name);

        if (
          base !== expected &&
          !types.some((type) => kebabCase(type) === base)
        ) {
          context.report({
            node,
            messageId: "fileName",
            data: { expected: `${expected}.${extension}`, name },
          });
        }
      },
    };
  },
});
