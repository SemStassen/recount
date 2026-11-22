import { Predicate } from "effect";
import { defineRule } from "vite-plus/lint/plugins";

export const rpcTagCaseRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Write RPC tags as `<capability>/<operation>` in kebab-case, such as `time-entry/list`.",
    },
    schema: [],
    messages: {
      rpcTag:
        "Write this RPC tag as `<capability>/<operation>` in kebab-case, such as `import/apply-integration`.",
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
          Predicate.isString(tag.value) &&
          !/^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(
            tag.value
          )
        ) {
          context.report({ node: tag, messageId: "rpcTag" });
        }
      },
    };
  },
});
