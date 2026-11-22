import type { TimeEntry } from "@recount/domain/time-entry";
import { useSelector } from "@tanstack/react-form";
import { Option, Schema, Struct } from "effect";

import { TimeEntryForm } from "./time-entry-form-schema.ts";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

/** An unsaved card in the calendar: the editor's open draft or a gesture's temporary preview. */
export type TimeEntryPreview = Pick<TimeEntry, "id" | "projectId" | "interval">;

/**
 * The open draft as a calendar card. The calendar calls this hook, not the editor, so a
 * drag of the draft re-renders only the calendar, not the page around it.
 */
export function useTimeEntryPreview({
  draftState,
  selection,
}: Pick<TimeEntryEditor, "draftState" | "selection">): TimeEntryPreview | null {
  // Subscribe to primitives only, so unrelated form state does not re-render the calendar.
  const startMillis = useSelector(
    draftState,
    (state) => state.values.interval.start
  );

  const endMillis = useSelector(
    draftState,
    (state) => state.values.interval.end
  );

  const projectId = useSelector(draftState, (state) => state.values.projectId);

  if (!selection) {
    return null;
  }

  // Only the fields the card shows, so typing notes does not re-render the calendar.
  return Schema.decodeOption(
    TimeEntryForm.mapFields(Struct.pick(["interval", "projectId"]))
  )({
    interval: { start: startMillis, end: endMillis },
    projectId,
  }).pipe(
    Option.map((draft) => ({ id: selection.id, ...draft })),
    Option.getOrNull
  );
}
