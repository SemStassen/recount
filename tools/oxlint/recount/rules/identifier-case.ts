import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const screamingCase = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;

const capitalizedAcronym = /[A-Z]{3,}/u;

// `optionUser`, `nullableRow`: the type already says the value may be missing. `maybeX` stays
// allowed for an Option that is narrowed into `x`, as in Effect's own Option docs.
const typePrefix = /^(?:option|opt|nullable)[A-Z]/u;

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
      typePrefix:
        "Name `{{name}}` for what it holds. Its type already says that it may be missing.",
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

    function checkTypePrefix(node: ESTree.Node | null | undefined) {
      if (node?.type === "Identifier" && typePrefix.test(node.name)) {
        context.report({
          node,
          messageId: "typePrefix",
          data: { name: node.name },
        });
      }
    }

    function checkParams(
      node: ESTree.Function | ESTree.ArrowFunctionExpression
    ) {
      for (const param of node.params) {
        checkTypePrefix(
          param.type === "AssignmentPattern" ? param.left : param
        );
      }
    }

    return {
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier") {
          return;
        }

        checkTypePrefix(node.id);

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
        checkParams(node);
      },
      FunctionExpression: checkParams,
      ArrowFunctionExpression: checkParams,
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
