import { useAtomValue } from "@effect/atom-react";

import {
  createTimeEntryMutation,
  updateTimeEntryMutation,
  deleteTimeEntryMutation,
} from "#atoms/time-tracking.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { calendarWritePendingAtom } from "../calendar/calendar-state.ts";

/** All entry points share the same UI write exclusion, including remounted forms. */
export function useTimeEntryWritePending() {
  const isDraggingWrite = useAtomValue(calendarWritePendingAtom);
  const isCreating = useWorkspaceAtomValue(createTimeEntryMutation).waiting;
  const isUpdating = useWorkspaceAtomValue(updateTimeEntryMutation).waiting;
  const isDeleting = useWorkspaceAtomValue(deleteTimeEntryMutation).waiting;

  return [isDraggingWrite, isCreating, isUpdating, isDeleting].includes(true);
}
