import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

// The class name a handler constructs in `Effect.fail(new X(...))`, also for `new Ns.X(...)`.
function failedClassName(handler: ESTree.Node): string | undefined {
  if (
    handler.type !== "ArrowFunctionExpression" &&
    handler.type !== "FunctionExpression"
  ) {
    return undefined;
  }

  let body: ESTree.Node | null = handler.body;

  if (body?.type === "BlockStatement") {
    const [statement] = body.body;

    if (body.body.length !== 1 || statement?.type !== "ReturnStatement") {
      return undefined;
    }

    body = statement.argument;
  }

  if (
    body?.type !== "CallExpression" ||
    body.callee.type !== "MemberExpression" ||
    body.callee.property.type !== "Identifier" ||
    body.callee.property.name !== "fail"
  ) {
    return undefined;
  }

  const [created] = body.arguments;

  if (created?.type !== "NewExpression") {
    return undefined;
  }

  const { callee } = created;

  if (callee.type === "Identifier") {
    return callee.name;
  }

  if (
    callee.type === "MemberExpression" &&
    callee.property.type === "Identifier"
  ) {
    return callee.property.name;
  }

  return undefined;
}

// A tag spelled as a string literal or a plain object key.
function tagText(node: ESTree.Node): string | undefined {
  if (node.type === "Literal") {
    return String(node.value);
  }

  return node.type === "Identifier" ? node.name : undefined;
}

export const noErrorRespellingRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Do not catch an error only to fail with another error of the same name.",
    },
    schema: [],
    messages: {
      respelled:
        "This catch turns `{{tag}}` into another `{{name}}`. Let the owner's error through; one name has one owner.",
    },
  },
  createOnce(context) {
    const check = (
      tagNode: ESTree.Node | undefined,
      handler: ESTree.Node | undefined,
      node: ESTree.Node
    ) => {
      const tag = tagNode === undefined ? undefined : tagText(tagNode);
      const name = tag?.split("/").at(-1);

      if (
        tag !== undefined &&
        name !== undefined &&
        handler !== undefined &&
        failedClassName(handler) === name
      ) {
        context.report({ node, messageId: "respelled", data: { tag, name } });
      }
    };

    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type !== "MemberExpression" ||
          callee.computed ||
          callee.property.type !== "Identifier"
        ) {
          return;
        }

        if (callee.property.name === "catchTag") {
          const [tag, handler] = node.arguments;

          if (tag?.type === "Literal") {
            check(tag, handler, node);
          }

          return;
        }

        if (callee.property.name !== "catchTags") {
          return;
        }

        const cases = node.arguments.find(
          (argument) => argument.type === "ObjectExpression"
        );

        for (const property of cases?.properties ?? []) {
          if (property.type !== "Property") {
            continue;
          }

          check(property.key, property.value, property);
        }
      },
    };
  },
});
