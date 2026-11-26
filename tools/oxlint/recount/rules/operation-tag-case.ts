import { Predicate } from "effect";
import { defineRule } from "vite-plus/lint/plugins";

export const operationTagCaseRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Write literal query RPC tags and desktop IPC channels as `<capability>/<operation>` in kebab-case, such as `time-entry/list`.",
    },
    schema: [],
    messages: {
      operationTag:
        "Write literal RPC tags and IPC channels as `<capability>/<operation>` in kebab-case, such as `time-entry/list-range`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        const isRpcMake =
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          callee.object.name === "Rpc" &&
          callee.property.type === "Identifier" &&
          callee.property.name === "make";

        const isIpcContract =
          callee.type === "Identifier" && callee.name === "defineIpcContract";

        if (!isRpcMake && !isIpcContract) {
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
          context.report({ node: tag, messageId: "operationTag" });
        }
      },
    };
  },
});
