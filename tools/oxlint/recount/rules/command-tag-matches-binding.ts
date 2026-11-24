import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { capability, owner } from "./import-ownership.ts";

const tagPattern = /^(?<capability>[a-z][a-z-]*)\/(?<name>[A-Z][A-Za-z]*)$/u;
const commandBuilders = new Set(["WorkspaceCommand", "UserCommand"]);

function isCommandBuilderCall(
  callee: ESTree.Expression,
  localCommandBuilders: ReadonlySet<string>
): boolean {
  if (callee.type === "Identifier") {
    return (
      commandBuilders.has(callee.name) || localCommandBuilders.has(callee.name)
    );
  }

  return (
    callee.type === "MemberExpression" &&
    callee.property.type === "Identifier" &&
    commandBuilders.has(callee.property.name)
  );
}

export const commandTagMatchesBindingRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Name a WorkspaceCommand or UserCommand `<capability>/<Name>` after its capability folder, and bind it to `<Name>Command`.",
    },
    schema: [],
    messages: {
      malformedTag:
        "Tag a Command as a literal `<capability>/<VerbEntity>`, such as `client/CreateClient`.",
      wrongCapability:
        "The tag `{{tag}}` names capability `{{tagCapability}}`, but the Command lives in `{{fileCapability}}`. A tag is wire contract, so fix it before it ships.",
      wrongBinding:
        "Bind the Command tagged `{{tag}}` to `{{expected}}`, so a search for either name finds the other.",
    },
  },
  createOnce(context) {
    const localCommandBuilders = new Set<string>();

    return {
      Program() {
        localCommandBuilders.clear();
      },
      ImportSpecifier(node) {
        if (
          node.imported.type === "Identifier" &&
          commandBuilders.has(node.imported.name)
        ) {
          localCommandBuilders.add(node.local.name);
        }
      },
      VariableDeclarator(node) {
        const { id, init } = node;

        if (
          id.type !== "Identifier" ||
          init?.type !== "CallExpression" ||
          !isCommandBuilderCall(init.callee, localCommandBuilders)
        ) {
          return;
        }

        const [tagArgument] = init.arguments;

        if (tagArgument?.type !== "Literal") {
          context.report({ node: init, messageId: "malformedTag" });

          return;
        }

        const tag = String(tagArgument.value);
        const groups = tagPattern.exec(tag)?.groups;

        if (groups?.capability === undefined || groups.name === undefined) {
          context.report({ node: tagArgument, messageId: "malformedTag" });

          return;
        }

        const fileCapability = capability(owner(context.filename));

        if (
          fileCapability !== undefined &&
          fileCapability !== groups.capability
        ) {
          context.report({
            node: tagArgument,
            messageId: "wrongCapability",
            data: { tag, tagCapability: groups.capability, fileCapability },
          });
        }

        const expected = `${groups.name}Command`;

        if (id.name !== expected) {
          context.report({
            node: id,
            messageId: "wrongBinding",
            data: { tag, expected },
          });
        }
      },
    };
  },
});
