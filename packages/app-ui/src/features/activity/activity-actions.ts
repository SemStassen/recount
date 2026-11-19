import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
} from "@recount/domain/activity";
import type { Activity } from "@recount/domain/activity";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Exit } from "effect";

import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

import { createActivityDialogHandle } from "./create-activity-dialog.tsx";

const notFoundMessages = {
  "activity/ActivityNotFoundError": "This activity no longer exists.",
} as const;

export const createActivity = defineAction({
  id: "activity.create",
  label: "New activity",
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateActivityCommand),
  run: () => {
    createActivityDialogHandle.open(null);
  },
});

const archiveActivity = defineAction<Activity>({
  id: "activity.archive",
  label: "Archive",
  commandLabel: "Archive activity",
  icon: Icons.Archive,
  isAvailable: (activity, { self }) =>
    activity.archivedAt === null &&
    mayRunCommand(self.role, ArchiveActivityCommand),
  run: async (activity, { pushCommands, exitToast }) => {
    const exit = await pushCommands([
      ArchiveActivityCommand.make({ input: { id: activity.id } }),
    ]);

    exitToast(exit, {
      success: "Activity archived",
      failure: "Couldn't archive activity",
      errorMessages: notFoundMessages,
    });

    return exit;
  },
});

const unarchiveActivity = defineAction<Activity>({
  id: "activity.unarchive",
  label: "Unarchive",
  commandLabel: "Unarchive activity",
  icon: Icons.Unarchive,
  isAvailable: (activity, { self }) =>
    activity.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveActivityCommand),
  run: async (activity, { pushCommands, exitToast }) => {
    const exit = await pushCommands([
      UnarchiveActivityCommand.make({ input: { id: activity.id } }),
    ]);

    exitToast(exit, {
      success: "Activity unarchived",
      failure: "Couldn't unarchive activity",
      errorMessages: notFoundMessages,
    });

    return exit;
  },
});

const deleteActivity = defineAction<Activity>({
  id: "activity.delete",
  label: "Delete",
  commandLabel: "Delete activity",
  icon: Icons.Delete,
  hotkey: "Mod+Backspace",
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteActivityCommand),
  run: async (activity, { confirm, pushCommands, exitToast, navigate }) =>
    await confirm(
      {
        title: `Delete ${activity.name}`,
        description: "Deleted activities are permanently lost.",
        confirmLabel: "Delete activity",
      },
      async () => {
        const exit = await pushCommands([
          DeleteActivityCommand.make({ input: { id: activity.id } }),
        ]);

        exitToast(exit, {
          failure: "Couldn't delete activity",
          errorMessages: {
            ...notFoundMessages,
            "activity/ActivityInUseError":
              "This activity has time entries. Archive it instead.",
          },
        });

        if (Exit.isSuccess(exit)) {
          void navigate({ to: "/$workspaceSlug/activities" });
        }

        return exit;
      }
    ),
});

/** Every action on one Activity, in the order surfaces show them. */
export const activityActions: ReadonlyArray<Action<Activity>> = [
  archiveActivity,
  unarchiveActivity,
  deleteActivity,
];
