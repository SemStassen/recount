import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

function isCommandDispatcherYield(
  init: ESTree.Expression | null,
  dispatcherServiceNames: ReadonlySet<string>
): boolean {
  if (init?.type !== "YieldExpression" || !init.delegate) {
    return false;
  }

  const { argument } = init;

  if (argument?.type === "Identifier") {
    return dispatcherServiceNames.has(argument.name);
  }

  return (
    argument?.type === "MemberExpression" &&
    argument.property.type === "Identifier" &&
    argument.property.name === "CommandDispatcher"
  );
}

export const noRawCommandDispatchRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Run several Commands through CommandDispatcher.withTransaction, not its raw dispatch.",
    },
    schema: [],
    messages: {
      rawDispatch:
        "Use commandDispatcher.withTransaction(Command, (dispatch) => ...). It runs the Commands in one transaction and accepts only those the Command's permissions cover. Only the push handler applies a single pushed Command with dispatch.",
    },
  },
  createOnce(context) {
    const dispatcherServiceNames = new Set<string>(["CommandDispatcher"]);
    const dispatcherBindings = new Set<string>(["commandDispatcher"]);

    return {
      Program() {
        dispatcherServiceNames.clear();
        dispatcherServiceNames.add("CommandDispatcher");
        dispatcherBindings.clear();
        dispatcherBindings.add("commandDispatcher");
      },
      ImportSpecifier(node) {
        if (
          node.imported.type === "Identifier" &&
          node.imported.name === "CommandDispatcher"
        ) {
          dispatcherServiceNames.add(node.local.name);
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type === "Identifier" &&
          isCommandDispatcherYield(node.init, dispatcherServiceNames)
        ) {
          dispatcherBindings.add(node.id.name);
        }

        if (
          node.id.type === "ObjectPattern" &&
          ((node.init?.type === "Identifier" &&
            dispatcherBindings.has(node.init.name)) ||
            isCommandDispatcherYield(node.init, dispatcherServiceNames)) &&
          node.id.properties.some(
            (property) =>
              property.type === "Property" &&
              property.key.type === "Identifier" &&
              property.key.name === "dispatch"
          )
        ) {
          context.report({ node, messageId: "rawDispatch" });
        }
      },
      MemberExpression(node) {
        if (
          node.object.type === "Identifier" &&
          dispatcherBindings.has(node.object.name) &&
          node.property.type === "Identifier" &&
          node.property.name === "dispatch"
        ) {
          context.report({ node, messageId: "rawDispatch" });
        }
      },
    };
  },
});
