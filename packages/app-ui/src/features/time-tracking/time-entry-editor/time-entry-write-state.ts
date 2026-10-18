import type { WorkspaceId } from "@recount/kernel";
import { Atom } from "effect/reactivity";

import {
  createTimeEntryMutation,
  updateTimeEntryMutation,
  deleteTimeEntryMutation,
} from "#atoms/time-tracking.ts";

import { timeEntryGestureWriteAtom } from "./time-entry-editor-state.ts";

export const timeEntryWritePendingAtom = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make((get) =>
      [
        get(timeEntryGestureWriteAtom),
        get(createTimeEntryMutation(workspaceId)).waiting,
        get(updateTimeEntryMutation(workspaceId)).waiting,
        get(deleteTimeEntryMutation(workspaceId)).waiting,
      ].includes(true)
    )
);
