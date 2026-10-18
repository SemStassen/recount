import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { TimeEntryId } from "@recount/kernel";
import type { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import type { WorkSuggestion } from "#host/work-suggestions.ts";

import type { timeEntryFieldsSchema } from "./time-entry-form-fields.tsx";

export type TimeEntryPanelState =
  | { readonly kind: "closed" }
  | {
      readonly kind: "create";
      readonly day: DateTime.Zoned;
      readonly initialValues?: typeof timeEntryFieldsSchema.Encoded;
      readonly previewId?: TimeEntryId | null;
      readonly selectionId?: TimeEntryId;
      readonly previewInterval?: {
        readonly startedAt: number;
        readonly stoppedAt: number;
      };
    }
  | {
      readonly kind: "update";
      readonly timeEntry: CompletedTimeEntry;
      readonly zone: DateTime.TimeZone;
      readonly previewInterval?: {
        readonly startedAt: number;
        readonly stoppedAt: number;
      };
    }
  | {
      readonly kind: "suggestion";
      readonly suggestion: WorkSuggestion;
      readonly zone: DateTime.TimeZone;
    };

export const timeEntryPanelAtom = Atom.make<TimeEntryPanelState>({
  kind: "closed",
});

/** Refresh the editing baseline without discarding an explicitly edited interval. */
export function refreshTimeEntryPanel(
  panel: TimeEntryPanelState,
  entries: ReadonlyArray<CompletedTimeEntry>
): TimeEntryPanelState {
  if (panel.kind !== "update") {
    return panel;
  }

  const latest = entries.find((entry) => entry.id === panel.timeEntry.id);

  if (!latest) {
    return { kind: "closed" };
  }

  if (latest === panel.timeEntry) {
    return panel;
  }

  const interval = panel.previewInterval;

  const hasLocalTimes =
    interval !== undefined &&
    (interval.startedAt !== panel.timeEntry.startedAt.epochMilliseconds ||
      interval.stoppedAt !== panel.timeEntry.stoppedAt.epochMilliseconds);

  return {
    ...panel,
    timeEntry: latest,
    previewInterval: hasLocalTimes
      ? interval
      : {
          startedAt: latest.startedAt.epochMilliseconds,
          stoppedAt: latest.stoppedAt.epochMilliseconds,
        },
  };
}
