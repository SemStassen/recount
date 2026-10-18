import type { WorkspaceId } from "@recount/kernel";
import { Atom } from "effect/reactivity";

import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";

import { timeEntryWritePendingAtom } from "../time-entry-editor/time-entry-write-state.ts";
import { createCalendarInteractionModel } from "./calendar-interaction-state.ts";

/** Workspace RPC reads are assembled here, outside the editing transition module. */
export const calendarInteractionAtoms = Atom.family(
  (workspaceId: WorkspaceId) =>
    createCalendarInteractionModel({
      entries: listTimeEntriesQuery(workspaceId),
      pending: timeEntryWritePendingAtom(workspaceId),
    })
);
