import type { TimeEntry } from "@recount/domain/time-entry";
import * as TimeRange from "@recount/kernel/time-range";
import { useSelector } from "@tanstack/react-form";
import { Schema } from "effect";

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
  // An edit to another field keeps these references, so it does not re-render the calendar.
  const interval = useSelector(draftState, (state) => state.values.interval);

  const projectId = useSelector(draftState, (state) => state.values.projectId);

  if (!selection || !Schema.is(TimeRange.Schema)(interval)) {
    return null;
  }

  return { id: selection.id, interval, projectId };
}
