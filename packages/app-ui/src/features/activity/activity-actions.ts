import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
} from "@recount/domain/activity";
import type { Activity } from "@recount/domain/activity";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import {
  askConfirmation,
  isOnRoute,
  navigateTo,
} from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { createActivityDialogHandle } from "./create-activity-dialog.tsx";

const notFoundMessages = {
  "activity/ActivityNotFoundError": "This activity no longer exists.",
} as const;

export const createActivityAction = defineAction({
  id: "activity.create",
  label: "New activity",
  icon: Icons.Plus,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, CreateActivityCommand),
  run: () =>
    Effect.sync(() => {
      createActivityDialogHandle.open(null);
    }),
});

const archiveActivityAction = defineAction<Activity>({
  id: "activity.archive",
  label: { short: "Archive", full: "Archive activity" },
  icon: Icons.Archive,
  isAvailable: (activity, selfWorkspaceMember) =>
    activity.archivedAt === null &&
    mayRunCommand(selfWorkspaceMember.role, ArchiveActivityCommand),
  run: (activity) =>
    withExitToast(
      mutateWorkspace(ArchiveActivityCommand.make({ activityId: activity.id })),
      {
        success: "Activity archived",
        failure: "Couldn't archive activity",
        errorMessages: notFoundMessages,
      }
    ),
});

const unarchiveActivityAction = defineAction<Activity>({
  id: "activity.unarchive",
  label: { short: "Unarchive", full: "Unarchive activity" },
  icon: Icons.Unarchive,
  isAvailable: (activity, selfWorkspaceMember) =>
    activity.archivedAt !== null &&
    mayRunCommand(selfWorkspaceMember.role, UnarchiveActivityCommand),
  run: (activity) =>
    withExitToast(
      mutateWorkspace(
        UnarchiveActivityCommand.make({ activityId: activity.id })
      ),
      {
        success: "Activity unarchived",
        failure: "Couldn't unarchive activity",
        errorMessages: notFoundMessages,
      }
    ),
});

const deleteActivityAction = defineAction<Activity>({
  id: "activity.delete",
  label: { short: "Delete", full: "Delete activity" },
  icon: Icons.Delete,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, DeleteActivityCommand),
  run: Effect.fnUntraced(function* (activity) {
    const isConfirmed = yield* askConfirmation({
      title: `Delete ${activity.name}`,
      description: "Deleted activities are permanently lost.",
      confirmLabel: "Delete activity",
    });

    if (!isConfirmed) {
      return;
    }

    yield* withExitToast(
      mutateWorkspace(DeleteActivityCommand.make({ activityId: activity.id })),
      {
        success: "Activity deleted",
        failure: "Couldn't delete activity",
        errorMessages: {
          ...notFoundMessages,
          "activity/ActivityInUseError":
            "This activity has time entries. Archive it instead.",
        },
      }
    );

    if (
      yield* isOnRoute({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/activities/$activityId",
        params: { activityId: activity.id },
      })
    ) {
      yield* navigateTo({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/activities",
        replace: true,
      });
    }
  }),
});

export const activityActions: ReadonlyArray<Action<Activity>> = [
  archiveActivityAction,
  unarchiveActivityAction,
  deleteActivityAction,
];
