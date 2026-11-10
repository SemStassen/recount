import {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/domain/time-tracking";
import type { TimeEntryId } from "@recount/kernel";
import { Exit } from "effect";

import { getSelfActiveWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { track } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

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
  const exitToast = useExitToast();

  const selfWorkspaceMember = useWorkspaceAtomSuspense(
    getSelfActiveWorkspaceMemberQuery
  );

  const { pushCommands, isPending } = usePushCommands();

  async function create(input: TimeEntryFields) {
    const exit = await pushCommands([
      CreateCompletedTimeEntryCommand.make({
        input: { ...input, workspaceMemberId: selfWorkspaceMember.id },
      }),
    ]);

    exitToast(exit, {
      failure: "Couldn't save time entry",
      errorMessages: fieldFailureMessages,
    });

    if (Exit.isSuccess(exit)) {
      track({ name: "time_entry_created" });
    }

    return Exit.isSuccess(exit);
  }

  async function update(id: TimeEntryId, patch: Partial<TimeEntryFields>) {
    const exit = await pushCommands([
      UpdateCompletedTimeEntryCommand.make({ input: { id, patch } }),
    ]);

    exitToast(exit, {
      failure: "Couldn't save time entry",
      errorMessages: {
        ...fieldFailureMessages,
        "time-tracking/TimeEntryNotFoundError": notFoundMessage,
        "time-tracking/CompletedTimeEntryExpectedError":
          "This time entry is a running timer. Stop the timer to edit it.",
      },
    });

    return Exit.isSuccess(exit);
  }

  async function remove(id: TimeEntryId) {
    const exit = await pushCommands([
      DeleteTimeEntryCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      failure: "Couldn't delete time entry",
      errorMessages: {
        "time-tracking/TimeEntryNotFoundError": notFoundMessage,
      },
    });

    return Exit.isSuccess(exit);
  }

  return { isWriting: isPending, create, update, remove };
}
