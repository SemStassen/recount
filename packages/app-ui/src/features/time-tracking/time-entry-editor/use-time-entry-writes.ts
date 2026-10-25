import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { TimeEntryId } from "@recount/kernel";
import { useToastManager } from "@recount/ui/toast";
import type { DateTime } from "effect";
import { Exit, Option } from "effect";
import { useState } from "react";

import {
  createTimeEntryMutation,
  deleteTimeEntryMutation,
  mergeTimeEntriesMutation,
  splitTimeEntryMutation,
  updateTimeEntryMutation,
} from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import type {
  FailureMessages,
  PartialFailureMessages,
} from "#lib/failure-message.ts";

import type { TimeEntryFields } from "./time-entry-form-schema.ts";

/** Failures of the fields a create or update writes. */
const fieldFailureMessages = {
  "rpc/v1/InvalidTimeEntryIntervalError":
    "The end time must be after the start.",
  "rpc/v1/ProjectNotFoundError": "The selected project no longer exists.",
  "rpc/v1/ActivityNotFoundError": "The selected activity no longer exists.",
  "rpc/v1/ActivityNotAssignableError":
    "Archived activities can't be assigned to time entries.",
} as const;

const notFoundMessage = "This time entry no longer exists.";

const runningTimerMessage =
  "This time entry is a running timer. Stop the timer to edit it.";

/**
 * Time Entry writes for the editor and review. Each resolves to its result, or None after
 * reporting the failure with a toast, so callers decide only what success means.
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

  const splitEntry = useWorkspaceAtomSet(splitTimeEntryMutation, {
    mode: "promiseExit",
  });

  const mergeEntries = useWorkspaceAtomSet(mergeTimeEntriesMutation, {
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

    return Exit.isSuccess(exit) ? Option.some(exit.value) : Option.none();
  }

  async function create(input: TimeEntryFields) {
    return await write(
      async () => await createEntry(input),
      "Couldn't save time entry",
      fieldFailureMessages
    );
  }

  async function update(id: TimeEntryId, patch: Partial<TimeEntryFields>) {
    return await write(
      async () => await updateEntry({ id, patch }),
      "Couldn't save time entry",
      {
        ...fieldFailureMessages,
        "rpc/v1/TimeEntryNotFoundError": notFoundMessage,
        "rpc/v1/CompletedTimeEntryExpectedError": runningTimerMessage,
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

  async function split(id: TimeEntryId, at: DateTime.Utc) {
    return await write(
      async () => await splitEntry({ id, at }),
      "Couldn't split time entry",
      {
        "rpc/v1/TimeEntryNotFoundError": notFoundMessage,
        "rpc/v1/CompletedTimeEntryExpectedError": runningTimerMessage,
        "rpc/v1/InvalidTimeEntryIntervalError":
          "A split must fall inside the time entry.",
      }
    );
  }

  async function merge(entry: CompletedTimeEntry, other: CompletedTimeEntry) {
    return await write(
      async () => await mergeEntries({ id: entry.id, otherId: other.id }),
      "Couldn't merge time entries",
      {
        "rpc/v1/TimeEntryNotFoundError": notFoundMessage,
        "rpc/v1/CompletedTimeEntryExpectedError": runningTimerMessage,
      }
    );
  }

  return { isWriting, create, update, remove, split, merge };
}
