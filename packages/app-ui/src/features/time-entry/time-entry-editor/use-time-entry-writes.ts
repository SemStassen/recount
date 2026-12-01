import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import type { TimeEntryId } from "@recount/kernel";
import { Effect, Exit } from "effect";
import { useTransition } from "react";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import {
  useWorkspaceAtomSuspense,
  useWorkspaceQuerySettled,
} from "#hooks/use-workspace-atom.ts";
import { showExitToast } from "#runtime/action-services.ts";
import type { ActionServices } from "#runtime/action-services.ts";
import { track } from "#runtime/runtime.ts";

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
  const runEffect = useRunEffect();

  const selfWorkspaceMember = useWorkspaceAtomSuspense(
    getSelfWorkspaceMemberQuery
  );

  const calendarSettled = useWorkspaceQuerySettled(calendarTimeEntriesQuery);
  const [isWriting, startTransition] = useTransition();

  const pushUntilShown = async (
    push: Effect.Effect<boolean, never, ActionServices>
  ) => {
    const exit = await runEffect(push);
    const isWritten = Exit.isSuccess(exit) && exit.value;

    if (isWritten) {
      await calendarSettled();
    }

    return isWritten;
  };

  const write = async (push: Effect.Effect<boolean, never, ActionServices>) => {
    const isWritten = pushUntilShown(push);

    startTransition(async () => {
      await isWritten;
    });

    return await isWritten;
  };

  const create = async (input: TimeEntryForm) =>
    await write(
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          mutateWorkspace(
            CreateTimeEntryCommand.make({
              ...input,
              workspaceMemberId: selfWorkspaceMember.id,
            })
          )
        );

        yield* showExitToast(exit, {
          failure: "Couldn't save time entry",
          errorMessages: fieldFailureMessages,
        });

        if (Exit.isSuccess(exit)) {
          track({ name: "time_entry_created" });
        }

        return Exit.isSuccess(exit);
      })
    );

  const update = async (id: TimeEntryId, patch: Partial<TimeEntryForm>) =>
    await write(
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          mutateWorkspace(
            UpdateTimeEntryCommand.make({ timeEntryId: id, patch })
          )
        );

        yield* showExitToast(exit, {
          failure: "Couldn't save time entry",
          errorMessages: {
            ...fieldFailureMessages,
            "time-entry/TimeEntryNotFoundError": notFoundMessage,
          },
        });

        return Exit.isSuccess(exit);
      })
    );

  const remove = async (id: TimeEntryId) =>
    await write(
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          mutateWorkspace(DeleteTimeEntryCommand.make({ timeEntryId: id }))
        );

        yield* showExitToast(exit, {
          failure: "Couldn't delete time entry",
          errorMessages: {
            "time-entry/TimeEntryNotFoundError": notFoundMessage,
          },
        });

        return Exit.isSuccess(exit);
      })
    );

  return { isWriting, create, update, remove };
}
