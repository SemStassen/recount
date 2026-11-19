import { useSelector } from "@tanstack/react-form";
import { Option, Schema, Struct } from "effect";

import type { TimeEntryPreview } from "../time-entry-interval.ts";
import { TimeEntryFields } from "./time-entry-form-schema.ts";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

/**
 * The open draft as a calendar card. The calendar calls this hook, not the editor, so a
 * drag of the draft re-renders only the calendar, not the page around it.
 */
export function useTimeEntryPreview({
  draftState,
  selection,
}: Pick<TimeEntryEditor, "draftState" | "selection">): TimeEntryPreview | null {
  // Subscribe to primitives only, so unrelated form state does not re-render the calendar.
  const startedAt = useSelector(draftState, (state) => state.values.startedAt);
  const stoppedAt = useSelector(draftState, (state) => state.values.stoppedAt);
  const projectId = useSelector(draftState, (state) => state.values.projectId);

  if (!selection) {
    return null;
  }

  // Only the fields the card shows, so typing notes does not re-render the calendar.
  return Schema.decodeOption(
    TimeEntryFields.mapFields(
      Struct.pick(["startedAt", "stoppedAt", "projectId"])
    )
  )({
    startedAt,
    stoppedAt,
    projectId,
  }).pipe(
    Option.map((draft) => ({
      id: selection.id,
      startedAt: draft.startedAt,
      stoppedAt: draft.stoppedAt,
      projectId: draft.projectId,
    })),
    Option.getOrNull
  );
}
