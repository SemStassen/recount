import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree, Scope } from "vite-plus/lint/plugins";

const nestedFunctionTypes = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
  "ClassDeclaration",
  "ClassExpression",
]);

function isNode(value: unknown): value is ESTree.Node {
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- AST children mix nodes with strings, numbers and null; only objects with a type are nodes.
  return typeof value === "object" && value !== null && "type" in value;
}

// The expressions a return statement can hand back, at any depth of the body.
// A nested function or class returns its own result, so the walk skips it.
function returnedExpressions(node: ESTree.Node): ReadonlyArray<ESTree.Node> {
  if (nestedFunctionTypes.has(node.type)) {
    return [];
  }

  if (node.type === "ReturnStatement") {
    return node.argument === null ? [] : [node.argument];
  }

  return Object.entries(node).flatMap(([key, value]) => {
    if (key === "parent") {
      return [];
    }

    const children: ReadonlyArray<unknown> = Array.isArray(value)
      ? value
      : [value];

    return children.filter(isNode).flatMap(returnedExpressions);
  });
}

// The identifiers an expression can evaluate to.
function resultIdentifiers(
  node: ESTree.Node
): ReadonlyArray<Extract<ESTree.Node, { type: "Identifier" }>> {
  if (node.type === "ParenthesizedExpression") {
    return resultIdentifiers(node.expression);
  }

  if (node.type === "ConditionalExpression") {
    return [
      ...resultIdentifiers(node.consequent),
      ...resultIdentifiers(node.alternate),
    ];
  }

  if (node.type === "LogicalExpression") {
    return [...resultIdentifiers(node.left), ...resultIdentifiers(node.right)];
  }

  return node.type === "Identifier" ? [node] : [];
}

export const noMapErrorPassthroughRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Remap only the errors that need it instead of handing some errors back from mapError.",
    },
    schema: [],
    messages: {
      passthrough:
        "This mapError hands some errors back unchanged. Remap only the errors that need it: catchTag the foreign tags, use timeoutOrElse for timeouts, or mapError before the already-mapped errors join.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;
        const mapper = node.arguments.at(-1);

        if (
          callee.type !== "MemberExpression" ||
          callee.computed ||
          callee.property.type !== "Identifier" ||
          callee.property.name !== "mapError" ||
          (mapper?.type !== "ArrowFunctionExpression" &&
            mapper?.type !== "FunctionExpression")
        ) {
          return;
        }

        const [parameter] = mapper.params;

        if (parameter?.type !== "Identifier") {
          return;
        }

        const { body } = mapper;

        if (body === null || body === undefined) {
          return;
        }

        // Compare bindings, not names: a nested `const error = …` shadows the parameter.
        const isMapperParameter = (
          identifier: Extract<ESTree.Node, { type: "Identifier" }>
        ) => {
          let scope: Scope | null = context.sourceCode.getScope(identifier);

          while (scope !== null) {
            const variable = scope.set.get(identifier.name);

            if (variable !== undefined) {
              return variable.defs.some(
                (definition) => definition.name === parameter
              );
            }

            scope = scope.upper;
          }

          return false;
        };

        const results =
          body.type === "BlockStatement" ? returnedExpressions(body) : [body];

        if (results.flatMap(resultIdentifiers).some(isMapperParameter)) {
          context.report({ node: mapper, messageId: "passthrough" });
        }
      },
    };
  },
});
