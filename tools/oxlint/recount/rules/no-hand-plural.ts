import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const isOne = (node: ESTree.Node) =>
  node.type === "Literal" && node.value === 1;

function words(node: ESTree.Node): ReadonlyArray<string> {
  if (node.type === "TemplateLiteral") {
    return node.quasis.flatMap((quasi) => words(quasi));
  }

  if (node.type === "TemplateElement") {
    return node.value.cooked?.toLowerCase().match(/[a-z]+/gu) ?? [];
  }

  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- ESTree literals also represent numbers and booleans; only strings hold words.
  if (node.type === "Literal" && typeof node.value === "string") {
    return node.value.toLowerCase().match(/[a-z]+/gu) ?? [];
  }

  return [];
}

// Inflections of one word extend it (day/days) or share a long stem (entry/entries).
const isInflection = (left: string, right: string) => {
  let stem = 0;

  while (stem < left.length && left[stem] === right[stem]) {
    stem += 1;
  }

  return (
    left !== right &&
    (stem === Math.min(left.length, right.length) || stem >= 4)
  );
};

export const noHandPluralRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Use plural from @recount/kernel instead of comparing a count with 1.",
    },
    schema: [],
    messages: {
      handPlural:
        "Use plural(count, { one, other }) from @recount/kernel to pick between singular and plural text.",
    },
  },
  createOnce(context) {
    return {
      ConditionalExpression(node) {
        const { test } = node;

        if (
          test.type !== "BinaryExpression" ||
          (test.operator !== "===" && test.operator !== "!==") ||
          !(isOne(test.left) || isOne(test.right))
        ) {
          return;
        }

        const otherWords = words(node.alternate);

        if (
          words(node.consequent).some((word) =>
            otherWords.some((otherWord) => isInflection(word, otherWord))
          )
        ) {
          context.report({ node, messageId: "handPlural" });
        }
      },
    };
  },
});
