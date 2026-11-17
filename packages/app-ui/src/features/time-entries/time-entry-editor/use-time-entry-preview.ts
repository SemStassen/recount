import { useSelector } from "@tanstack/react-form";
import { Option, Schema, Struct } from "effect";

import type { TimeEntryPreview } from "../time-entry-preview.ts";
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
  const start = useSelector(draftState, (state) => state.values.period.start);
  const end = useSelector(draftState, (state) => state.values.period.end);
  const projectId = useSelector(draftState, (state) => state.values.projectId);

  if (!selection) {
    return null;
  }

  // Only the fields the card shows, so typing notes does not re-render the calendar.
  return Schema.decodeOption(
    TimeEntryFields.mapFields(Struct.pick(["period", "projectId"]))
  )({
    period: { start, end },
    projectId,
  }).pipe(
    Option.map((draft) => ({
      id: selection.id,
      period: draft.period,
      projectId: draft.projectId,
    })),
    Option.getOrNull
  );
}
