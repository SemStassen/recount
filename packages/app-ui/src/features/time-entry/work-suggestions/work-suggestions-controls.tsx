import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AsyncResult } from "effect/reactivity";

import type {
  WorkSuggestionDay,
  WorkSuggestionDayRange,
} from "#host/work-suggestions.ts";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useWorkSuggestionReview } from "./use-work-suggestion-review.ts";
import {
  useWorkSuggestionDay,
  useWorkSuggestionGeneration,
} from "./use-work-suggestions.ts";

const styles = stylex.create({
  root: {
    flex: "1",
    gap: $spacing[1],
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  row: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
  },
  end: {
    justifyContent: "flex-end",
  },
  summary: {
    gap: $spacing[1],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "inline-flex",
    fontSize: $fontSize.xs,
    marginInlineEnd: "auto",
  },
  error: {
    color: $color.destructive,
    fontSize: $fontSize.xs,
  },
});

interface GenerationControlsProps {
  readonly dayRange: WorkSuggestionDayRange;
  readonly day: WorkSuggestionDay | null;
}

function GenerationControls({ dayRange, day }: GenerationControlsProps) {
  const {
    generation,
    isBusyElsewhere,
    canGenerate,
    canCancel,
    error,
    regenerate,
    cancel,
  } = useWorkSuggestionGeneration(dayRange);

  let label = day?.through == null ? "Generate" : "Regenerate day";

  if (isBusyElsewhere) {
    label = "Generating another day…";
  }

  if (generation?.kind === "generating") {
    const { progress } = generation;

    label = {
      none: "Generating…",
      reading: "Reading recorded activity…",
      classifying: `Classifying block ${(progress?.completed ?? 0) + 1} of ${progress?.total ?? 0}…`,
      complete: "Finishing…",
    }[progress?.phase ?? "none"];
  }

  if (generation?.kind === "cancelling") {
    label = "Cancelling…";
  }

  return (
    <>
      <div {...stylex.props(styles.row, styles.end)}>
        {canCancel && (
          <Button variant="ghost" size="sm" onClick={cancel}>
            Cancel
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          disabled={!canGenerate}
          onClick={regenerate}
        >
          <Icons.CursorMagicSelect /> {label}
        </Button>
      </div>
      {error != null && (
        <span role="alert" {...stylex.props(styles.error)}>
          {error}
        </span>
      )}
    </>
  );
}

interface WorkSuggestionsControlsProps {
  readonly editor: TimeEntryEditor;
}

export function WorkSuggestionsControls({
  editor,
}: WorkSuggestionsControlsProps) {
  const review = useWorkSuggestionReview(editor);
  const { dayRange, dayResult } = useWorkSuggestionDay();
  const day = AsyncResult.getOrElse(dayResult, () => null);

  const acceptable = day === null ? [] : review.knownSuggestions(day);

  const pendingCount =
    day?.suggestions.filter(({ status }) => status.kind === "pending").length ??
    0;

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.row)}>
        {pendingCount > 0 && (
          <output {...stylex.props(styles.summary)}>
            {pendingCount} to review
          </output>
        )}
        {day != null && acceptable.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            disabled={review.isPending}
            onClick={() => {
              void review.acceptAll(day, acceptable);
            }}
          >
            Accept {acceptable.length}
          </Button>
        )}
      </div>
      <GenerationControls dayRange={dayRange} day={day} />
    </div>
  );
}
