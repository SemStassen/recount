import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const isCommandParameter = (parameter: ESTree.Node | undefined) => {
  const type =
    parameter?.type === "Identifier"
      ? parameter.typeAnnotation?.typeAnnotation
      : undefined;

  return (
    type?.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    type.typeName.name.endsWith("Command")
  );
};

export const operationTakesCommandRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Give each Operation one parameter: the Command it carries out.",
    },
    schema: [],
    messages: {
      notCommand:
        "An Operation takes exactly one parameter, typed as its `…Command`, so the Command can be replayed as it is.",
    },
  },
  createOnce(context) {
    return {
      TSInterfaceDeclaration(node) {
        if (!node.id.name.endsWith("OperationsShape")) {
          return;
        }

        for (const member of node.body.body) {
          const type =
            member.type === "TSPropertySignature"
              ? member.typeAnnotation?.typeAnnotation
              : member;

          const params =
            type?.type === "TSMethodSignature" ||
            type?.type === "TSFunctionType"
              ? type.params
              : undefined;

          if (
            params !== undefined &&
            (params.length !== 1 || !isCommandParameter(params[0]))
          ) {
            context.report({ node: member, messageId: "notCommand" });
          }
        }
      },
    };
  },
});
