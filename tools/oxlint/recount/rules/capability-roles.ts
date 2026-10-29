import { defineRule } from "vite-plus/lint/plugins";

import { importedFile, owner } from "./import-ownership.ts";

// A capability has the same name in domain and in runtime-server, for example `client`.
function capability(filename: string): string | undefined {
  const source = owner(filename);

  if (source?.name === "domain") {
    return /^src\/(?<capability>[^/]+)\//u.exec(source.file)?.groups
      ?.capability;
  }

  if (source?.name === "runtime-server") {
    return /^src\/capabilities\/(?<capability>[^/]+)\//u.exec(source.file)
      ?.groups?.capability;
  }

  return undefined;
}

function role(filename: string): "operations" | "queries" | undefined {
  if (filename.endsWith("-operations.ts")) {
    return "operations";
  }

  return filename.endsWith("-queries.ts") ? "queries" : undefined;
}

export const capabilityRolesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep the command side and the read side apart, and keep each repository inside its capability.",
    },
    schema: [],
    messages: {
      operationsUseQueries:
        "Operations read through repositories and lookup ports, not through `{{name}}`.",
      foreignRepository:
        "`{{name}}` belongs to another capability. Read through its lookup port, and write through its Operations.",
      queriesUseCommandSide:
        "Queries read with their own SQL. They do not use `{{name}}`.",
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        const fileRole = role(context.filename);
        const fileCapability = capability(context.filename);

        if (fileRole === undefined || fileCapability === undefined) {
          return;
        }

        const targetCapability = capability(
          importedFile(context.filename, node.source.value)
        );

        for (const specifier of node.specifiers) {
          if (
            specifier.type !== "ImportSpecifier" ||
            specifier.imported.type !== "Identifier"
          ) {
            continue;
          }

          const { name } = specifier.imported;

          if (fileRole === "operations" && name.endsWith("Queries")) {
            context.report({
              node: specifier,
              messageId: "operationsUseQueries",
              data: { name },
            });
          } else if (
            fileRole === "operations" &&
            name.endsWith("Repository") &&
            !name.endsWith("LookupRepository") &&
            targetCapability !== undefined &&
            targetCapability !== fileCapability
          ) {
            context.report({
              node: specifier,
              messageId: "foreignRepository",
              data: { name },
            });
          } else if (
            fileRole === "queries" &&
            (name.endsWith("Repository") || name.endsWith("Operations"))
          ) {
            context.report({
              node: specifier,
              messageId: "queriesUseCommandSide",
              data: { name },
            });
          }
        }
      },
    };
  },
});
