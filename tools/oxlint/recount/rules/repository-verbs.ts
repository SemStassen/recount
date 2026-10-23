import { defineRule } from "vite-plus/lint/plugins";

const storageVerb =
  /^(?:insert|update|upsert|delete|find|get|list)(?:[A-Z]|$)/u;

export const repositoryVerbsRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Name repository methods with the storage verb they perform.",
    },
    schema: [],
    messages: {
      verb: "Start repository method `{{name}}` with a storage verb: insert, update, upsert, delete, find, get or list.",
    },
  },
  createOnce(context) {
    return {
      TSInterfaceDeclaration(node) {
        if (!node.id.name.endsWith("RepositoryShape")) {
          return;
        }

        for (const member of node.body.body) {
          if (
            (member.type === "TSPropertySignature" ||
              member.type === "TSMethodSignature") &&
            !member.computed &&
            member.key.type === "Identifier" &&
            !storageVerb.test(member.key.name)
          ) {
            context.report({
              node: member.key,
              messageId: "verb",
              data: { name: member.key.name },
            });
          }
        }
      },
    };
  },
});
