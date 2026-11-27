import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { owner } from "./import-ownership.ts";

function isActorScoped(filename: string): boolean {
  const source = owner(filename);

  return (
    (source?.name === "domain" && source.file.startsWith("src/")) ||
    (source?.name === "runtime-server" &&
      source.file.startsWith("src/capabilities/"))
  );
}

export const oneActorPerFileRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep a Workspace Operation on WorkspaceActor: a file that reads WorkspaceActor does not read UserActor.",
    },
    schema: [],
    messages: {
      userActorBesideWorkspaceActor:
        "This file reads `WorkspaceActor`, so it runs for a Workspace and does not read `UserActor`. Take what the Workspace Command needs from `WorkspaceActor`; code that runs for a User lives in its own file.",
    },
  },
  createOnce(context) {
    let isWorkspaceFile = false;
    let userActorReference: ESTree.Node | undefined;

    return {
      before() {
        isWorkspaceFile = false;
        userActorReference = undefined;

        return isActorScoped(context.filename);
      },
      Identifier(node) {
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
