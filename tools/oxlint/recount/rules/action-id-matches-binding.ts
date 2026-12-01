import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const idPattern = /^(?:(?<entity>[a-z][a-z-]*)\.)?(?<verb>[a-z][a-z-]*)$/u;

const capitalize = (word: string) =>
  `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

const pascalCase = (kebab: string) => kebab.split("-").map(capitalize).join("");

function idValue(call: ESTree.CallExpression) {
  const [definition] = call.arguments;

  if (definition?.type !== "ObjectExpression") {
    return null;
  }

  const property = definition.properties.find(
    (candidate) =>
      candidate.type === "Property" &&
      !candidate.computed &&
      candidate.key.type === "Identifier" &&
      candidate.key.name === "id"
  );

  if (property?.type !== "Property") {
    return null;
  }

  return property.value;
}

export const actionIdMatchesBindingRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Give every action a literal id `<entity>.<verb>` (bound to `<verb><Entity>Action`) or standalone `<verb>` (bound to `<verb>Action`).",
    },
    schema: [],
    messages: {
      unbound:
        "Bind the result of `defineAction` to a const, so the action has a name.",
      malformedId:
        "Give the action a literal id `<entity>.<verb>`, such as `project.delete`, or a standalone `<verb>`, such as `sign-out`.",
      wrongBinding:
        "Bind the action with id `{{id}}` to `{{expected}}`, so a search for either name finds the other.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type !== "Identifier" ||
          node.callee.name !== "defineAction"
        ) {
          return;
        }

        const { parent } = node;

        if (
          parent.type !== "VariableDeclarator" ||
          parent.id.type !== "Identifier" ||
          parent.parent.type !== "VariableDeclaration" ||
          parent.parent.kind !== "const"
        ) {
          context.report({ node, messageId: "unbound" });

          return;
        }

        const value = idValue(node);

        if (value?.type !== "Literal") {
          context.report({ node: value ?? node, messageId: "malformedId" });

          return;
        }

        const id = String(value.value);
        const groups = idPattern.exec(id)?.groups;

        if (groups?.verb === undefined) {
          context.report({ node: value, messageId: "malformedId" });

          return;
        }

        const verbName = `${groups.verb.charAt(0)}${pascalCase(groups.verb).slice(1)}`;

        const entityName =
          groups.entity === undefined ? "" : pascalCase(groups.entity);

        const expected = `${verbName}${entityName}Action`;

        if (parent.id.name !== expected) {
          context.report({
            node: parent.id,
            messageId: "wrongBinding",
            data: { id, expected },
          });
        }
      },
    };
  },
});
