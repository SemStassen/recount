import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import type { TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { Effect } from "effect";

import {
  useWorkspaceQuerySuspense,
  useWorkspaceQuerySettled,
} from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { trackEvent } from "#runtime/analytics.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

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

const createTimeEntry = Effect.fnUntraced(function* (
  workspaceMemberId: WorkspaceMemberId,
  input: TimeEntryForm,
  calendarSettled: () => Promise<void>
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

  yield* Effect.promise(calendarSettled);

  return result;
});

const updateTimeEntry = Effect.fnUntraced(function* (
  id: TimeEntryId,
  patch: Partial<TimeEntryForm>,
  calendarSettled: () => Promise<void>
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

  yield* Effect.promise(calendarSettled);

  return result;
});

const deleteTimeEntry = Effect.fnUntraced(function* (
  id: TimeEntryId,
  calendarSettled: () => Promise<void>
) {
  const result = yield* withExitToast(
    mutateWorkspace(DeleteTimeEntryCommand.make({ timeEntryId: id })),
    {
      failure: "Couldn't delete time entry",
      errorMessages: {
        "time-entry/TimeEntryNotFoundError": notFoundMessage,
      },
    }
  );

  yield* Effect.promise(calendarSettled);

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

  const calendarSettled = useWorkspaceQuerySettled(calendarTimeEntriesQuery);

  return {
    create: (input: TimeEntryForm) =>
      createTimeEntry(selfWorkspaceMember.id, input, calendarSettled),
    update: (id: TimeEntryId, patch: Partial<TimeEntryForm>) =>
      updateTimeEntry(id, patch, calendarSettled),
    delete: (id: TimeEntryId) => deleteTimeEntry(id, calendarSettled),
  };
}
