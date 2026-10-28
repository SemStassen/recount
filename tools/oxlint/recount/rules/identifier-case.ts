import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const screamingCase = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;

const capitalizedAcronym = /[A-Z]{3,}/u;

// `Schema.Struct`, `Schema.Finite`: Schema names its schema constructors in
// PascalCase and its other functions (`decodeSync`) in camelCase.
function isSchemaMember(node: ESTree.Node): boolean {
  return (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.object.name === "Schema" &&
    node.property.type === "Identifier" &&
    /^[A-Z]/u.test(node.property.name)
  );
}

function isSchemaConstruction(node: ESTree.Node): boolean {
  if (isSchemaMember(node)) {
    return true;
  }

  if (node.type !== "CallExpression") {
    return false;
  }

  const { callee } = node;

  if (isSchemaMember(callee)) {
    return true;
  }

  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier" &&
    ["pipe", "check", "annotate"].includes(callee.property.name) &&
    isSchemaConstruction(callee.object)
  );
}

export const identifierCaseRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Use PascalCase for types and camelCase for values. Write acronyms as words.",
    },
    schema: [],
    messages: {
      screaming:
        "Name `{{name}}` in camelCase. `const` already marks a fixed value.",
      schema: "Name `{{name}}` in PascalCase; a schema defines a type.",
      acronym: "Write the acronym in `{{name}}` as a word (`Uuid`, `Http`).",
    },
  },
  createOnce(context) {
    function checkAcronym(node: ESTree.Node | null | undefined) {
      if (
        node?.type === "Identifier" &&
        !screamingCase.test(node.name) &&
        capitalizedAcronym.test(node.name)
      ) {
        context.report({
          node,
          messageId: "acronym",
          data: { name: node.name },
        });
      }
    }

    return {
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier") {
          return;
        }

        const { name } = node.id;

        if (name.length > 1 && screamingCase.test(name)) {
          context.report({
            node: node.id,
            messageId: "screaming",
            data: { name },
          });

          return;
        }

        if (
          node.init !== null &&
          /^[a-z]/u.test(name) &&
          isSchemaConstruction(node.init)
        ) {
          context.report({
            node: node.id,
            messageId: "schema",
            data: { name },
          });
        }

        checkAcronym(node.id);
      },
      FunctionDeclaration(node) {
        checkAcronym(node.id);
      },
      ClassDeclaration(node) {
        checkAcronym(node.id);
      },
      TSInterfaceDeclaration(node) {
        checkAcronym(node.id);
      },
      TSTypeAliasDeclaration(node) {
        checkAcronym(node.id);
      },
    };
  },
});
