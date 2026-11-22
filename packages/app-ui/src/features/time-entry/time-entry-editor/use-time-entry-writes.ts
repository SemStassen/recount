import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import type { TimeEntryId } from "@recount/kernel";
import { Exit } from "effect";
import { useTransition } from "react";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspaceAtomSuspense,
  useWorkspaceQuerySettled,
} from "#hooks/use-workspace-atom.ts";
import { track } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { calendarTimeEntriesQuery } from "../calendar-time-entries-query.ts";
import type { TimeEntryForm } from "./time-entry-form-schema.ts";

const fieldFailureMessages = {
  "time-entry/InvalidTimeEntryIntervalError":
    "The end time can't be before the start.",
  "project/ProjectNotFoundError": "The selected project no longer exists.",
  "activity/ActivityNotFoundError": "The selected activity no longer exists.",
  "time-entry/ActivityNotAssignableError":
    "Archived activities can't be assigned to time entries.",
  "time-entry/ProjectNotAssignableError":
    "Archived projects can't be assigned to time entries.",
} as const;

const notFoundMessage = "This time entry no longer exists.";

/**
 * Time Entry writes for the editor and the review. Each write resolves to whether it succeeded,
 * once the calendar shows the change, so a closed draft never uncovers the old entries. A toast
 * reports a failure. Thus callers decide only what success means for the draft.
 */
export function useTimeEntryWrites() {
  const exitToast = useExitToast();

  const selfWorkspaceMember = useWorkspaceAtomSuspense(
    getSelfWorkspaceMemberQuery
  );

  const pushCommands = usePushCommands();
  const calendarSettled = useWorkspaceQuerySettled(calendarTimeEntriesQuery);
  const [isWriting, startTransition] = useTransition();

  const pushUntilShown = async (push: () => Promise<boolean>) => {
    const isWritten = await push();

    if (isWritten) {
      await calendarSettled();
    }

    return isWritten;
  };

  const write = async (push: () => Promise<boolean>) => {
    const isWritten = pushUntilShown(push);

    startTransition(async () => {
      await isWritten;
    });

    return await isWritten;
  };

  const create = async (input: TimeEntryForm) =>
    await write(async () => {
      const exit = await pushCommands([
        CreateTimeEntryCommand.make({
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
    });

  const update = async (id: TimeEntryId, patch: Partial<TimeEntryForm>) =>
    await write(async () => {
      const exit = await pushCommands([
        UpdateTimeEntryCommand.make({ input: { id, patch } }),
      ]);

      exitToast(exit, {
        failure: "Couldn't save time entry",
        errorMessages: {
          ...fieldFailureMessages,
          "time-entry/TimeEntryNotFoundError": notFoundMessage,
        },
      });

      return Exit.isSuccess(exit);
    });

  const remove = async (id: TimeEntryId) =>
    await write(async () => {
      const exit = await pushCommands([
        DeleteTimeEntryCommand.make({ input: { id } }),
      ]);

      exitToast(exit, {
        failure: "Couldn't delete time entry",
        errorMessages: {
          "time-entry/TimeEntryNotFoundError": notFoundMessage,
        },
      });

      return Exit.isSuccess(exit);
    });

  return { isWriting, create, update, remove };
}
