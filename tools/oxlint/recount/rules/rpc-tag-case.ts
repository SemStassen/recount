import { defineRule } from "vite-plus/lint/plugins";

export const rpcTagCaseRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Write RPC tags as `v<n>/<capability>/<operation>` in kebab-case, such as `v1/time-tracking/list-time-entries`.",
    },
    schema: [],
    messages: {
      rpcTag:
        "Write this RPC tag as `v<n>/<capability>/<operation>` in kebab-case, such as `v1/integration/apply-import`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type !== "MemberExpression" ||
          callee.object.type !== "Identifier" ||
          callee.object.name !== "Rpc" ||
          callee.property.type !== "Identifier" ||
          callee.property.name !== "make"
        ) {
          return;
        }

        const [tag] = node.arguments;

        if (
          tag?.type === "Literal" &&
          // oxlint-disable-next-line anti-slop/no-runtime-typeof -- ESTree literals also represent numbers and booleans; RPC tags must be strings.
          typeof tag.value === "string" &&
          !/^v\d+(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){2,}$/u.test(tag.value)
        ) {
          context.report({ node: tag, messageId: "rpcTag" });
        }
      },
    };
  },
});
