import { defineRule } from "vite-plus/lint/plugins";

// `guards.X` takes `unknown` and parses the whole member, so on a typed value a field that
// fails its check silently takes the other branch, and passing the wrong object compiles.
export const noTaggedUnionGuardsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Check a tagged union member with match, isAnyOf or its discriminant instead of guards.",
    },
    schema: [],
    messages: {
      guards:
        'This call uses `{{union}}.guards.{{member}}`. `guards` re-validates every field from `unknown`, so a typed value with an invalid field silently takes the fallback branch. Fix: use `{{union}}.isAnyOf(["{{member}}"])` or `{{union}}.match` on typed values, or `Schema.is({{union}}.cases.{{member}})` for `unknown`.',
    },
  },
  createOnce(context) {
    return {
      MemberExpression(node) {
        const { object } = node;

        if (
          object.type !== "MemberExpression" ||
          object.object.type !== "Identifier" ||
          !/^[A-Z]/u.test(object.object.name) ||
          object.property.type !== "Identifier" ||
          object.property.name !== "guards"
        ) {
          return;
        }

        context.report({
          node,
          messageId: "guards",
          data: {
            union: object.object.name,
            member:
              node.property.type === "Identifier" ? node.property.name : "Tag",
          },
        });
      },
    };
  },
});
