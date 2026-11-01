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
        "Call Schema.{{name}}(schema)(input) where it is used. Name the schema if it is long, not the decoder.",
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
