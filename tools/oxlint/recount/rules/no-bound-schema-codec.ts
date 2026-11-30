import { defineRule } from "vite-plus/lint/plugins";

// Parsers and guards only. Combinators such as `decodeTo` and `encodeKeys` build schemas.
const codec =
  /^(?:(?:decode|encode)(?:Unknown)?(?:Effect|Exit|Option|Promise|Result|Sync)?|is|asserts)$/u;

export const noBoundSchemaCodecRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Call a Schema decoder, encoder or guard where it is used instead of binding it to a name.",
    },
    schema: [],
    messages: {
      boundCodec:
        "This binding pre-applies `Schema.{{name}}` into a helper. Bound decoder bindings add indirection when reading boundary checks. Fix: name the schema if needed and call `Schema.{{name}}(schema)(input)` at the call site.",
    },
  },
  createOnce(context) {
    return {
      VariableDeclarator(node) {
        const { init } = node;

        if (
          init?.type !== "CallExpression" ||
          init.callee.type !== "MemberExpression" ||
          init.callee.object.type !== "Identifier" ||
          init.callee.object.name !== "Schema" ||
          init.callee.property.type !== "Identifier" ||
          !codec.test(init.callee.property.name)
        ) {
          return;
        }

        context.report({
          node,
          messageId: "boundCodec",
          data: { name: init.callee.property.name },
        });
      },
    };
  },
});
