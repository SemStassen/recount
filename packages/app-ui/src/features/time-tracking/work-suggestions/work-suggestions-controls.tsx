import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { useWorkSuggestionActions } from "./use-work-suggestions.ts";

export function WorkSuggestionsControls() {
  const {
    isGenerating,
    isCancelling,
    progress,
    canCancel,
    canGenerate,
    error,
    generate,
    cancel,
  } = useWorkSuggestionActions();

  let generateLabel = "Generate";

  if (isGenerating) {
    generateLabel = "Generating…";
  }

  if (progress?.phase === "reading") {
    generateLabel = "Reading activity…";
  }

  if (progress?.phase === "classifying") {
    generateLabel = `Classifying ${progress.completed} of ${progress.total}…`;
  }

  if (progress?.phase === "complete") {
    generateLabel = "Finishing…";
  }

  if (isCancelling) {
    generateLabel = "Cancelling…";
  }

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.actions)}>
        {canCancel && (
          <Button variant="ghost" size="sm" onClick={cancel}>
            {isCancelling ? "Retry cancellation" : "Cancel"}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          disabled={!canGenerate}
          onClick={generate}
        >
          <Icons.CursorMagicSelect /> {generateLabel}
        </Button>
      </div>
      {error != null && <span role="alert">{error}</span>}
    </div>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  actions: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    justifyContent: "flex-end",
  },
});
