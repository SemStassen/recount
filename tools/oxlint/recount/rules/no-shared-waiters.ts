import { defineRule } from "vite-plus/lint/plugins";

const waiters = new Set([
  "Deferred",
  "Latch",
  "PartitionedSemaphore",
  "PubSub",
  "Queue",
  "Ref",
  "Semaphore",
  "SubscriptionRef",
  "SynchronizedRef",
]);

export const noSharedWaitersRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Build Effect coordination state inside the Layer or scope that owns it.",
    },
    schema: [],
    messages: {
      sharedWaiter:
        "`{{name}}.makeUnsafe` builds state outside any owner, so every runtime and test shares it. Build it with `yield* {{name}}.make(...)` in the Layer or scope that owns it.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          waiters.has(callee.object.name) &&
          callee.property.type === "Identifier" &&
          callee.property.name === "makeUnsafe"
        ) {
          context.report({
            node,
            messageId: "sharedWaiter",
            data: { name: callee.object.name },
          });
        }
      },
    };
  },
});
