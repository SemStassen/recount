import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

// The service of `yield* Mailer` or `yield* FileSystem.FileSystem`. A lowercase member, such as
// `Effect.scope` or `DateTime.now`, yields a value, not a service.
function serviceIdentifier(argument: ESTree.Node | null | undefined) {
  if (argument?.type === "Identifier") {
    return argument;
  }

  if (
    argument?.type === "MemberExpression" &&
    argument.object.type === "Identifier" &&
    /^[A-Z]/u.test(argument.object.name) &&
    argument.property.type === "Identifier"
  ) {
    return argument.property;
  }

  return null;
}

export const serviceBindingNameRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Bind a yielded service to the camelCase of its class name, so one service has one name everywhere.",
    },
    schema: [],
    messages: {
      bindingName:
        "This binding names yielded service `{{service}}` differently from its tag. Inconsistent local names make cross-file service searches harder. Fix: bind it as `const {{expected}} = yield* {{service}};`.",
    },
  },
  createOnce(context) {
    return {
      VariableDeclarator(node) {
        const { id, init } = node;

        if (
          id.type !== "Identifier" ||
          init?.type !== "YieldExpression" ||
          !init.delegate
        ) {
          return;
        }

        const service = serviceIdentifier(init.argument)?.name ?? "";

        // `Alchemy.ALCHEMY_DEV` is a constant, not a service.
        if (!/^[A-Z][a-z]/u.test(service)) {
          return;
        }

        const expected = `${service.charAt(0).toLowerCase()}${service.slice(1)}`;

        if (id.name !== expected) {
          context.report({
            node: id,
            messageId: "bindingName",
            data: { service, expected },
          });
        }
      },
    };
  },
});
