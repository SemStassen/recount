import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function isParameter(node: ESTree.Node | null, name: string): boolean {
  if (node?.type === "ParenthesizedExpression") {
    return isParameter(node.expression, name);
  }

  if (node?.type === "ConditionalExpression") {
    return (
      isParameter(node.consequent, name) || isParameter(node.alternate, name)
    );
  }

  return node?.type === "Identifier" && node.name === name;
}

// Nested functions are not walked: their returns are not the mapper's result.
function returnsParameter(node: ESTree.Node | null, name: string): boolean {
  if (node === null) {
    return false;
  }

  if (node.type === "ReturnStatement") {
    return isParameter(node.argument, name);
  }

  if (node.type === "BlockStatement") {
    return node.body.some((statement) => returnsParameter(statement, name));
  }

  if (node.type === "IfStatement") {
    return (
      returnsParameter(node.consequent, name) ||
      returnsParameter(node.alternate, name)
    );
  }

  if (node.type === "SwitchStatement") {
    return node.cases.some((switchCase) =>
      switchCase.consequent.some((statement) =>
        returnsParameter(statement, name)
      )
    );
  }

  return false;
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

        if (
          body?.type === "BlockStatement"
            ? returnsParameter(body, parameter.name)
            : isParameter(body ?? null, parameter.name)
        ) {
          context.report({ node: mapper, messageId: "passthrough" });
        }
      },
    };
  },
});
