import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Duration } from "effect";
import { AsyncResult } from "effect/reactivity";

import type {
  WorkSuggestionDay,
  WorkSuggestionDayRange,
} from "#host/work-suggestions.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { summarizeReviewDay } from "./review-summary.ts";
import { useWorkSuggestionReview } from "./use-work-suggestion-review.ts";
import {
  useWorkSuggestionDay,
  useWorkSuggestionGeneration,
} from "./use-work-suggestions.ts";

/** The day's review header: what is left, bulk acceptance, and generation. */
export function WorkSuggestionsControls({
  editor,
  timeEntries,
}: {
  readonly editor: TimeEntryEditor;
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
}) {
  const review = useWorkSuggestionReview(editor);
  const { dayRange, dayResult } = useWorkSuggestionDay();
  const day = AsyncResult.getOrElse(dayResult, () => null);

  const acceptable =
    day === null ? [] : review.acceptableSuggestions(day, timeEntries);

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.row)}>
        {day != null && (
          <ReviewDaySummary day={day} timeEntries={timeEntries} />
        )}
        {day != null && acceptable.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            disabled={review.isWriting}
            onClick={() => {
              void review.acceptAll(day, acceptable);
            }}
          >
            {acceptAllLabel(day, acceptable.length)}
          </Button>
        )}
      </div>
      <GenerationControls dayRange={dayRange} day={day} />
    </div>
  );
}

/** Says what it will do before doing it, such as "Accept 6, skip 2 to check". */
function acceptAllLabel(day: WorkSuggestionDay, acceptable: number) {
  const pending = day.suggestions.filter(
    ({ status }) => status.kind === "pending"
  ).length;

  return pending > acceptable
    ? `Accept ${acceptable}, skip ${pending - acceptable} to check`
    : `Accept all ${acceptable}`;
}

/** Confirmed time and what is still waiting; a reviewed day reads as finished. */
function ReviewDaySummary({
  day,
  timeEntries,
}: {
  readonly day: WorkSuggestionDay;
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
}) {
  const summary = summarizeReviewDay(day, timeEntries);

  return (
    <output {...stylex.props(styles.summary)}>
      {formatDuration(Duration.millis(summary.confirmedMillis))} confirmed
      {summary.isReviewed && (
        <>
          {" · "}
          <Icons.Check aria-hidden={true} /> Reviewed
        </>
      )}
      {summary.pendingCount > 0 && (
        <>
          {` · ${summary.pendingCount} to review`}
          {summary.unconfirmedMillis > 0 &&
            ` (${formatDuration(Duration.millis(summary.unconfirmedMillis))} not entered yet)`}
        </>
      )}
    </output>
  );
}

function GenerationControls({
  dayRange,
  day,
}: {
  readonly dayRange: WorkSuggestionDayRange;
  readonly day: WorkSuggestionDay | null;
}) {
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
      reading: "Reading activity…",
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
            {generation?.kind === "cancelling"
              ? "Retry cancellation"
              : "Cancel"}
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

const styles = stylex.create({
  root: {
    flex: 1,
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
