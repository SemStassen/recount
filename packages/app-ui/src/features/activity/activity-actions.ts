import {
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
} from "@recount/domain/activity";
import type { Activity } from "@recount/domain/activity";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import { defineAction } from "#lib/action.ts";
import type { Action, ActionViewer } from "#lib/action.ts";
import { confirm, navigate, toastExit } from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";

import { createActivityDialogHandle } from "./create-activity-dialog.tsx";

const notFoundMessages = {
  "activity/ActivityNotFoundError": "This activity no longer exists.",
} as const;

export const createActivity = defineAction({
  id: "activity.create",
  label: { short: "New activity", full: "New activity" },
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateActivityCommand),
  run: () =>
    Effect.sync(() => {
      createActivityDialogHandle.open(null);
    }),
});

const archiveActivity = defineAction<Activity>({
  id: "activity.archive",
  label: { short: "Archive", full: "Archive activity" },
  icon: Icons.Archive,
  isAvailable: (activity, { self }) =>
    activity.archivedAt === null &&
    mayRunCommand(self.role, ArchiveActivityCommand),
  run: Effect.fnUntraced(function* (
    activity: Activity,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        ArchiveActivityCommand.make({ input: { id: activity.id } }),
      ])
    );

    yield* toastExit(exit, {
      success: "Activity archived",
      failure: "Couldn't archive activity",
      errorMessages: notFoundMessages,
    });
  }),
});

const unarchiveActivity = defineAction<Activity>({
  id: "activity.unarchive",
  label: { short: "Unarchive", full: "Unarchive activity" },
  icon: Icons.Unarchive,
  isAvailable: (activity, { self }) =>
    activity.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveActivityCommand),
  run: Effect.fnUntraced(function* (
    activity: Activity,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        UnarchiveActivityCommand.make({ input: { id: activity.id } }),
      ])
    );

    yield* toastExit(exit, {
      success: "Activity unarchived",
      failure: "Couldn't unarchive activity",
      errorMessages: notFoundMessages,
    });
  }),
});

const deleteActivity = defineAction<Activity>({
  id: "activity.delete",
  label: { short: "Delete", full: "Delete activity" },
  icon: Icons.Delete,
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteActivityCommand),
  run: Effect.fnUntraced(function* (
    activity: Activity,
    { workspace }: ActionViewer
  ) {
    const isConfirmed = yield* confirm({
      title: `Delete ${activity.name}`,
      description: "Deleted activities are permanently lost.",
      confirmLabel: "Delete activity",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        DeleteActivityCommand.make({ input: { id: activity.id } }),
      ])
    );

    yield* toastExit(exit, {
      failure: "Couldn't delete activity",
      errorMessages: {
        ...notFoundMessages,
        "activity/ActivityInUseError":
          "This activity has time entries. Archive it instead.",
      },
    });

    if (Exit.isSuccess(exit)) {
      yield* navigate({
        to: "/$workspaceSlug/activities",
        params: { workspaceSlug: workspace.slug },
      });
    }
  }),
});

export const activityActions: ReadonlyArray<Action<Activity>> = [
  archiveActivity,
  unarchiveActivity,
  deleteActivity,
];
