import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import type { TimeEntryId } from "@recount/kernel";
import { Effect, Exit } from "effect";
import { useTransition } from "react";

import {
  useWorkspaceQuerySuspense,
  useWorkspaceQuerySettled,
} from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { track } from "#runtime/runtime.ts";
import { withExitToast } from "#runtime/ui-services.ts";
import type { HandledFailure, UiServices } from "#runtime/ui-services.ts";
import { useRunWorkspaceEffect } from "#runtime/use-run-effect.ts";

import { calendarTimeEntriesQuery } from "../calendar-time-entries-query.ts";
import type { TimeEntryForm } from "./time-entry-form-schema.ts";

const fieldFailureMessages = {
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
  const runEffect = useRunWorkspaceEffect();

  const selfWorkspaceMember = useWorkspaceQuerySuspense(
    getSelfWorkspaceMemberQuery
  );

  const calendarSettled = useWorkspaceQuerySettled(calendarTimeEntriesQuery);
  const [isWriting, startTransition] = useTransition();

  const pushUntilShown = async (
    push: Effect.Effect<unknown, HandledFailure, UiServices>
  ) => {
    const exit = await runEffect(push);
    const isWritten = Exit.isSuccess(exit);

    if (isWritten) {
      await calendarSettled();
    }

    return isWritten;
  };

  const write = async (
    push: Effect.Effect<unknown, HandledFailure, UiServices>
  ) => {
    const isWritten = pushUntilShown(push);

    startTransition(async () => {
      await isWritten;
    });

    return await isWritten;
  };

  const create = async (input: TimeEntryForm) =>
    await write(
      withExitToast(
        mutateWorkspace(
          CreateTimeEntryCommand.make({
            ...input,
            workspaceMemberId: selfWorkspaceMember.id,
          })
        ),
        {
          failure: "Couldn't save time entry",
          errorMessages: fieldFailureMessages,
        }
      ).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            track({ name: "time_entry_created" });
          })
        )
      )
    );

  const update = async (id: TimeEntryId, patch: Partial<TimeEntryForm>) =>
    await write(
      withExitToast(
        mutateWorkspace(
          UpdateTimeEntryCommand.make({ timeEntryId: id, patch })
        ),
        {
          failure: "Couldn't save time entry",
          errorMessages: {
            ...fieldFailureMessages,
            "time-entry/TimeEntryNotFoundError": notFoundMessage,
          },
        }
      )
    );

  const remove = async (id: TimeEntryId) =>
    await write(
      withExitToast(
        mutateWorkspace(DeleteTimeEntryCommand.make({ timeEntryId: id })),
        {
          failure: "Couldn't delete time entry",
          errorMessages: {
            "time-entry/TimeEntryNotFoundError": notFoundMessage,
          },
        }
      )
    );

  return { isWriting, create, update, remove };
}
