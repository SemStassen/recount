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
import { failureMessage } from "#lib/failure-message.ts";
import type {
  FailureMessages,
  PartialFailureMessages,
} from "#lib/failure-message.ts";
import { track } from "#runtime/runtime.ts";

import type { TimeEntryFields } from "./time-entry-form-schema.ts";

/** Failures of the fields a create or update writes. */
const fieldFailureMessages = {
  "rpc/v1/InvalidTimeEntryIntervalError":
    "The end time must be after the start.",
  "rpc/v1/ProjectNotFoundError": "The selected project no longer exists.",
  "rpc/v1/ActivityNotFoundError": "The selected activity no longer exists.",
  "rpc/v1/ActivityNotAssignableError":
    "Archived activities can't be assigned to time entries.",
  "rpc/v1/ProjectNotAssignableError":
    "Archived projects can't be assigned to time entries.",
} as const;

const notFoundMessage = "This time entry no longer exists.";

/**
 * Time Entry writes for the editor and the review. Each write resolves to whether it succeeded. A
 * toast reports a failure. Thus callers decide only what success means for the draft.
 */
export function useTimeEntryWrites() {
  // One write at a time keeps a draft's saves in the order they were made.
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

  async function write<A, E, const M extends PartialFailureMessages<E>>(
    run: () => Promise<Exit.Exit<A, E>>,
    failureTitle: string,
    failureMessages: FailureMessages<E, M>
  ) {
    setIsWriting(true);

    const exit = await run().finally(() => {
      setIsWriting(false);
    });

    if (Exit.isFailure(exit)) {
      toast.add({
        type: "error",
        title: failureTitle,
        description: failureMessage<E, M>(exit.cause, failureMessages),
      });
    }

    return Exit.isSuccess(exit);
  }

  async function create(input: TimeEntryFields) {
    const isCreated = await write(
      async () => await createEntry(input),
      "Couldn't save time entry",
      fieldFailureMessages
    );

    if (isCreated) {
      track({ name: "time_entry_created" });
    }

    return isCreated;
  }

  async function update(id: TimeEntryId, patch: Partial<TimeEntryFields>) {
    return await write(
      async () => await updateEntry({ id, patch }),
      "Couldn't save time entry",
      {
        ...fieldFailureMessages,
        "rpc/v1/TimeEntryNotFoundError": notFoundMessage,
        "rpc/v1/CompletedTimeEntryExpectedError":
          "This time entry is a running timer. Stop the timer to edit it.",
      }
    );
  }

  async function remove(id: TimeEntryId) {
    return await write(
      async () => await deleteEntry({ id }),
      "Couldn't delete time entry",
      { "rpc/v1/TimeEntryNotFoundError": notFoundMessage }
    );
  }

  return { isWriting, create, update, remove };
}
