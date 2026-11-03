import { defineRule } from "vite-plus/lint/plugins";

const disableDirective =
  /^\s*\*?\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?\b/u;

const reason = /\s--\s+\S/u;

export const directiveReasonRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Give every lint disable directive a reason after `--`.",
    },
    schema: [],
    messages: {
      reason:
        "Say why this override is safe: `// oxlint-disable-next-line <rule> -- <reason>`.",
    },
  },
  createOnce(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (
            disableDirective.test(comment.value) &&
            !reason.test(comment.value)
          ) {
            context.report({ loc: comment.loc, messageId: "reason" });
          }
        }
      },
    };
  },
});
