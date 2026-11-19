import { defineRule } from "vite-plus/lint/plugins";

const disableDirective =
  /^\s*\*?\s*(?:oxlint|eslint)-disable(?<scope>-next-line|-line)?\b/u;

const reason = /\s--\s+\S/u;

export const directiveReasonRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disable lint one line at a time, and give every disable a reason after `--`.",
    },
    schema: [],
    messages: {
      reason:
        "Say why this override is safe: `// oxlint-disable-next-line <rule> -- <reason>`.",
      oneLine:
        "Disable one line with `// oxlint-disable-next-line <rule> -- <reason>`, not a block or a file.",
    },
  },
  createOnce(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const directive = disableDirective.exec(comment.value);

          if (directive === null) {
            continue;
          }

          if (directive.groups?.scope === undefined) {
            context.report({ loc: comment.loc, messageId: "oneLine" });
          } else if (!reason.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: "reason" });
          }
        }
      },
    };
  },
});
