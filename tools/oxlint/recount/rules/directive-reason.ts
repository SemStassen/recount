import { defineRule } from "vite-plus/lint/plugins";

const disableDirective =
  /^\s*\*?\s*(?:oxlint|eslint)-disable(?<scope>-next-line|-line)?\b/u;

const effectDiagnosticDirective =
  /^\s*\*?\s*@effect-diagnostics(?<scope>-next-line)?\b/u;

const reason = /\s--\s+\S/u;

export const directiveReasonRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disable lint or Effect diagnostics one line at a time, and give every override a reason after `--`.",
    },
    schema: [],
    messages: {
      reason:
        "This lint override has no reason. Readers cannot tell why disabling the rule is safe. Fix: write `// oxlint-disable-next-line <rule> -- <reason>`.",
      oneLine:
        "This lint override applies to a block or file. Broad disables hide new violations in nearby lines. Fix: disable one line with `// oxlint-disable-next-line <rule> -- <reason>`.",
      effectReason:
        "This Effect diagnostic override has no reason. Readers cannot tell why ignoring the diagnostic is safe. Fix: write `// @effect-diagnostics-next-line <rule>:off -- <reason>`.",
      effectOneLine:
        "This Effect diagnostic override applies to the whole file. File-wide overrides hide new diagnostics in later edits. Fix: disable one line with `// @effect-diagnostics-next-line <rule>:off -- <reason>`.",
    },
  },
  createOnce(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const directive = disableDirective.exec(comment.value);

          if (directive !== null) {
            if (directive.groups?.scope === undefined) {
              context.report({ loc: comment.loc, messageId: "oneLine" });
            } else if (!reason.test(comment.value)) {
              context.report({ loc: comment.loc, messageId: "reason" });
            }

            continue;
          }

          const effectDirective = effectDiagnosticDirective.exec(comment.value);

          if (effectDirective === null) {
            continue;
          }

          if (effectDirective.groups?.scope === undefined) {
            context.report({ loc: comment.loc, messageId: "effectOneLine" });
          } else if (!reason.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: "effectReason" });
          }
        }
      },
    };
  },
});
