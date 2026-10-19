import type { TimeEntryId } from "@recount/kernel";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";
import { useState } from "react";

import {
  createTimeEntryMutation,
  deleteTimeEntryMutation,
  updateTimeEntryMutation,
} from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";

import type { TimeEntryFields } from "./time-entry-form-schema.ts";

/**
 * Time Entry writes for the editor. Each resolves to whether it succeeded and reports
 * failure with a toast, so callers decide only what success means for the draft.
 */
export function useTimeEntryWrites() {
  // Each write RPC shares one mutation atom, so a second write would interrupt a pending one.
  const [isWriting, setIsWriting] = useState(false);

  const toast = useToastManager();

  const createEntry = useWorkspaceAtomSet(createTimeEntryMutation, {
    mode: "promiseExit",
  });

  const updateEntry = useWorkspaceAtomSet(updateTimeEntryMutation, {
    mode: "promiseExit",
  });

  const deleteEntry = useWorkspaceAtomSet(deleteTimeEntryMutation, {
    mode: "promiseExit",
  });

  async function write(
    run: () => Promise<Exit.Exit<unknown, unknown>>,
    failureTitle: string
  ) {
    setIsWriting(true);

    const exit = await run().finally(() => {
      setIsWriting(false);
    });

    if (Exit.isFailure(exit)) {
      toast.add({ type: "error", title: failureTitle });
    }

    return Exit.isSuccess(exit);
  }

  async function create(input: TimeEntryFields) {
    return await write(
      async () => await createEntry({ payload: input }),
      "Couldn't save time entry"
    );
  }

  async function update(id: TimeEntryId, patch: Partial<TimeEntryFields>) {
    return await write(
      async () => await updateEntry({ payload: { id, patch } }),
      "Couldn't save time entry"
    );
  }

  async function remove(id: TimeEntryId) {
    return await write(
      async () => await deleteEntry({ payload: { id } }),
      "Couldn't delete time entry"
    );
  }

  return { isWriting, create, update, remove };
}
