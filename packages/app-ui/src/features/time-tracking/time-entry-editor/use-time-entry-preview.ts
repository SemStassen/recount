import { useStore } from "@tanstack/react-form";
import { Option, Schema } from "effect";

import type { TimeEntryPreview } from "../time-entry-interval.ts";
import { timeEntryFieldsSchema } from "./time-entry-form-schema.ts";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

const decodeDraft = Schema.decodeOption(timeEntryFieldsSchema);

/**
 * The open draft as a calendar card. Called by the calendar rather than the editor, so
 * dragging the draft re-renders the calendar and not the page around it.
 */
export function useTimeEntryPreview({
  draftState,
  selection,
}: Pick<TimeEntryEditor, "draftState" | "selection">): TimeEntryPreview | null {
  // Subscribe to primitives only, so unrelated form state does not re-render the calendar.
  const startedAt = useStore(draftState, (state) => state.values.startedAt);
  const stoppedAt = useStore(draftState, (state) => state.values.stoppedAt);
  const projectId = useStore(draftState, (state) => state.values.projectId);
  const activityId = useStore(draftState, (state) => state.values.activityId);

  if (!selection) {
    return null;
  }

  return decodeDraft({ startedAt, stoppedAt, projectId, activityId }).pipe(
    Option.map((draft) => ({
      id: selection.id,
      startedAt: draft.startedAt,
      stoppedAt: draft.stoppedAt,
      projectId: draft.projectId,
    })),
    Option.getOrNull
  );
}
