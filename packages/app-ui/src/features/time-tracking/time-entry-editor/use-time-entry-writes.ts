import {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/domain/time-tracking";
import type { TimeEntryId } from "@recount/kernel";
import { useToastManager } from "@recount/ui/toast";
import { Effect, Exit, Semaphore } from "effect";
import { useRef, useState } from "react";

import { usePushCommand } from "#hooks/use-push-command.ts";
import { failureMessage } from "#lib/failure-message.ts";
import type {
  FailureMessages,
  PartialFailureMessages,
} from "#lib/failure-message.ts";
import { track } from "#runtime/runtime.ts";

import type { TimeEntryFields } from "./time-entry-form-schema.ts";

/** Failures of the fields a create or update writes. */
const fieldFailureMessages = {
  "time-tracking/InvalidTimeEntryIntervalError":
    "The end time must be after the start.",
  "project/ProjectNotFoundError": "The selected project no longer exists.",
  "activity/ActivityNotFoundError": "The selected activity no longer exists.",
  "time-tracking/ActivityNotAssignableError":
    "Archived activities can't be assigned to time entries.",
  "time-tracking/ProjectNotAssignableError":
    "Archived projects can't be assigned to time entries.",
} as const;

const notFoundMessage = "This time entry no longer exists.";

/**
 * Time Entry writes for the editor and the review. Each write resolves to whether it succeeded. A
 * toast reports a failure. Thus callers decide only what success means for the draft.
 */
export function useTimeEntryWrites() {
  // Two pushes in flight can reach the server out of order, so each write waits for the one before
  // it. The editor and the Work Suggestion review share this writer, so the order covers both.
  const writeTurn = useRef(Semaphore.makeUnsafe(1));
  const [writeCount, setWriteCount] = useState(0);

  const toast = useToastManager();

  const pushCommand = usePushCommand();

  async function write<A, E, const M extends PartialFailureMessages<E>>(
    run: () => Promise<Exit.Exit<A, E>>,
    failureTitle: string,
    failureMessages: FailureMessages<E, M>
  ) {
    setWriteCount((count) => count + 1);

    const exit = await Effect.runPromise(
      Effect.promise(run).pipe(
        Semaphore.withPermit(writeTurn.current),
        Effect.ensuring(
          Effect.sync(() => {
            setWriteCount((count) => count - 1);
          })
        )
      )
    );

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
      async () =>
        await pushCommand(CreateCompletedTimeEntryCommand.make(input)),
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
      async () =>
        await pushCommand(UpdateCompletedTimeEntryCommand.make({ id, patch })),
      "Couldn't save time entry",
      {
        ...fieldFailureMessages,
        "time-tracking/TimeEntryNotFoundError": notFoundMessage,
        "time-tracking/CompletedTimeEntryExpectedError":
          "This time entry is a running timer. Stop the timer to edit it.",
      }
    );
  }

  async function remove(id: TimeEntryId) {
    return await write(
      async () => await pushCommand(DeleteTimeEntryCommand.make({ id })),
      "Couldn't delete time entry",
      { "time-tracking/TimeEntryNotFoundError": notFoundMessage }
    );
  }

  return { isWriting: writeCount > 0, create, update, remove };
}
