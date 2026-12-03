import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import type { TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { Effect } from "effect";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { trackEvent } from "#runtime/analytics.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { waitForCalendarTimeEntries } from "../calendar-time-entries-query.ts";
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

const createTimeEntry = Effect.fnUntraced(function* (
  workspaceMemberId: WorkspaceMemberId,
  input: TimeEntryForm
) {
  const result = yield* withExitToast(
    mutateWorkspace(
      CreateTimeEntryCommand.make({
        ...input,
        workspaceMemberId,
      })
    ),
    {
      failure: "Couldn't save time entry",
      errorMessages: fieldFailureMessages,
    }
  );

  yield* trackEvent({ name: "time_entry_created" });

  yield* waitForCalendarTimeEntries;

  return result;
});

const updateTimeEntry = Effect.fnUntraced(function* (
  id: TimeEntryId,
  patch: Partial<TimeEntryForm>
) {
  const result = yield* withExitToast(
    mutateWorkspace(UpdateTimeEntryCommand.make({ timeEntryId: id, patch })),
    {
      failure: "Couldn't save time entry",
      errorMessages: {
        ...fieldFailureMessages,
        "time-entry/TimeEntryNotFoundError": notFoundMessage,
      },
    }
  );

  yield* waitForCalendarTimeEntries;

  return result;
});

const deleteTimeEntry = Effect.fnUntraced(function* (id: TimeEntryId) {
  const result = yield* withExitToast(
    mutateWorkspace(DeleteTimeEntryCommand.make({ timeEntryId: id })),
    {
      failure: "Couldn't delete time entry",
      errorMessages: {
        "time-entry/TimeEntryNotFoundError": notFoundMessage,
      },
    }
  );

  yield* waitForCalendarTimeEntries;

  return result;
});

/**
 * Time Entry writes for the editor and the review. Each write completes once the calendar
 * shows the change, so a closed draft never uncovers the old entries. A toast reports a
 * failure and fails with `ToastedFailure`. Thus callers decide only what success means for
 * the draft.
 */
export function useTimeEntryWrites() {
  const selfWorkspaceMember = useWorkspaceQuerySuspense(
    getSelfWorkspaceMemberQuery
  );

  return {
    create: (input: TimeEntryForm) =>
      createTimeEntry(selfWorkspaceMember.id, input),
    update: (id: TimeEntryId, patch: Partial<TimeEntryForm>) =>
      updateTimeEntry(id, patch),
    delete: (id: TimeEntryId) => deleteTimeEntry(id),
  };
}

export type TimeEntryWrites = ReturnType<typeof useTimeEntryWrites>;
