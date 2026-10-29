import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

// An actor holds facts about the caller, not behavior, so pure rules can take it.
function isServiceShape(node: ESTree.TSTypeReference): boolean {
  const { typeName } = node;

  if (typeName.type === "Identifier") {
    return (
      typeName.name.endsWith("Shape") && !typeName.name.endsWith("ActorShape")
    );
  }

  return (
    typeName.type === "TSQualifiedName" &&
    typeName.right.name === "Shape" &&
    typeName.left.type === "TSQualifiedName" &&
    typeName.left.right.name === "Service" &&
    typeName.left.left.type === "Identifier" &&
    typeName.left.left.name === "Context"
  );
}

// Nodes between a type reference and the parameter or field that it types.
function isTypePosition(node: ESTree.Node): boolean {
  return (
    (node.type.startsWith("TS") &&
      node.type !== "TSAsExpression" &&
      node.type !== "TSSatisfiesExpression") ||
    node.type === "Identifier" ||
    node.type === "ObjectPattern" ||
    node.type === "ArrayPattern" ||
    node.type === "AssignmentPattern" ||
    node.type === "RestElement"
  );
}

/** Whether the type sits in a parameter's annotation or in a field of an object type or class. */
function isPassed(node: ESTree.Node): boolean {
  const { parent } = node;

  if (parent === null || parent === undefined) {
    return false;
  }

  // A function that returns a service, such as a registry lookup, passes nothing in.
  if ("returnType" in parent && parent.returnType === node) {
    return false;
  }

  if (
    (parent.type === "TSPropertySignature" ||
      parent.type === "PropertyDefinition") &&
    parent.typeAnnotation === node
  ) {
    return true;
  }

  // Type arguments, as in `Context.Service<Mailer, MailerShape>`, also sit in `params`.
  const isParameter =
    parent.type !== "TSTypeParameterInstantiation" &&
    "params" in parent &&
    Array.isArray(parent.params) &&
    parent.params.some((param: ESTree.Node) => param === node);

  return isParameter || (isTypePosition(parent) && isPassed(parent));
}

export const noServiceParamsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Read Effect services from context instead of passing them as parameters or fields.",
    },
    schema: [],
    messages: {
      fromContext:
        "Yield the service from context (`yield* Service`) or provide it to the scope instead of passing its Shape as a parameter or field.",
    },
  },
  createOnce(context) {
    return {
      TSTypeReference(node) {
        if (isServiceShape(node) && isPassed(node)) {
          context.report({ node, messageId: "fromContext" });
        }
      },
    };
  },
});
