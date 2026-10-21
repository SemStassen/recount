import { ProjectId } from "@recount/kernel";
import { useStore } from "@tanstack/react-form";
import { DateTime } from "effect";

import type { TimeEntryPreview } from "../time-entry-interval.ts";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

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

  return selection
    ? {
        id: selection.id,
        startedAt: DateTime.makeUnsafe(startedAt),
        stoppedAt: DateTime.makeUnsafe(stoppedAt),
        // The form holds encoded IDs; every value it holds came from a ProjectId.
        projectId: projectId === null ? null : ProjectId.make(projectId),
      }
    : null;
}
