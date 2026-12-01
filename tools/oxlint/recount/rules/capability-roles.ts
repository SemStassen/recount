import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { capability, importedFile, owner } from "./import-ownership.ts";

function role(filename: string): "operations" | "queries" | undefined {
  if (filename.endsWith("-operations.ts")) {
    return "operations";
  }

  return filename.endsWith("-queries.ts") ? "queries" : undefined;
}

function isActorScoped(filename: string): boolean {
  const source = owner(filename);

  return (
    (source?.name === "domain" && source.file.startsWith("src/")) ||
    (source?.name === "runtime-server" &&
      source.file.startsWith("src/capabilities/"))
  );
}

export const capabilityRolesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep the command side and read side apart, keep repositories inside their capability, and keep WorkspaceActor files free of UserActor.",
    },
    schema: [],
    messages: {
      operationsUseQueries:
        "Operations import `{{name}}` from the read side. Coupling writes to query views mixes read projections into domain state transitions. Fix: read through repositories or lookup ports instead of `{{name}}`.",
      foreignRepository:
        "This capability imports `{{name}}` from another capability. Direct cross-capability repository writes bypass the owning capability's invariants. Fix: read through its lookup port or write through its Operations.",
      queriesUseCommandSide:
        "Queries import `{{name}}` from the command side. Coupling read queries to repositories or Operations mixes write abstractions into SQL projections. Fix: query the required tables directly in SQL.",
      userActorBesideWorkspaceActor:
        "This file references `UserActor` alongside `WorkspaceActor`. Mixing User-scoped and Workspace-scoped actors blurs the authorization boundary. Fix: take what the Workspace Operation needs from `WorkspaceActor`, and keep User-scoped logic in its own file.",
    },
  },
  createOnce(context) {
    let fileRole: "operations" | "queries" | undefined;
    let fileCapability: string | undefined;
    let isActorScopedFile = false;
    let isWorkspaceFile = false;
    let userActorReference: ESTree.Node | undefined;

    return {
      before() {
        fileRole = role(context.filename);
        fileCapability = capability(owner(context.filename));
        isActorScopedFile = isActorScoped(context.filename);
        isWorkspaceFile = false;
        userActorReference = undefined;

        return (
          isActorScopedFile ||
          (fileRole !== undefined && fileCapability !== undefined)
        );
      },
      ImportDeclaration(node) {
        if (fileRole === undefined || fileCapability === undefined) {
          return;
        }

        const targetCapability = capability(
          owner(importedFile(context.filename, node.source.value))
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
      Identifier(node) {
        if (!isActorScopedFile) {
          return;
        }

        if (
          node.parent.type === "Property" &&
          node.parent.key === node &&
          !node.parent.computed &&
          !node.parent.shorthand
        ) {
          return;
        }

        if (node.name === "WorkspaceActor") {
          isWorkspaceFile = true;
        } else if (node.name === "UserActor") {
          userActorReference ??= node;
        }
      },
      "Program:exit"() {
        if (isWorkspaceFile && userActorReference !== undefined) {
          context.report({
            node: userActorReference,
            messageId: "userActorBesideWorkspaceActor",
          });
        }
      },
    };
  },
});
