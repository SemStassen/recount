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
import type { Action } from "#lib/action.ts";
import {
  askConfirmation,
  navigateAwayFrom,
  showExitToast,
} from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";

import { createActivityDialogHandle } from "./create-activity-dialog.tsx";

const notFoundMessages = {
  "activity/ActivityNotFoundError": "This activity no longer exists.",
} as const;

export const createActivityAction = defineAction({
  id: "activity.create",
  label: { short: "New activity", full: "New activity" },
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateActivityCommand),
  run: () =>
    Effect.sync(() => {
      createActivityDialogHandle.open(null);
    }),
});

const archiveActivityAction = defineAction<Activity>({
  id: "activity.archive",
  label: { short: "Archive", full: "Archive activity" },
  icon: Icons.Archive,
  isAvailable: (activity, { self }) =>
    activity.archivedAt === null &&
    mayRunCommand(self.role, ArchiveActivityCommand),
  run: Effect.fnUntraced(function* (activity) {
    const exit = yield* Effect.exit(
      pushCommands([
        ArchiveActivityCommand.make({ input: { id: activity.id } }),
      ])
    );

    yield* showExitToast(exit, {
      success: "Activity archived",
      failure: "Couldn't archive activity",
      errorMessages: notFoundMessages,
    });
  }),
});

const unarchiveActivityAction = defineAction<Activity>({
  id: "activity.unarchive",
  label: { short: "Unarchive", full: "Unarchive activity" },
  icon: Icons.Unarchive,
  isAvailable: (activity, { self }) =>
    activity.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveActivityCommand),
  run: Effect.fnUntraced(function* (activity) {
    const exit = yield* Effect.exit(
      pushCommands([
        UnarchiveActivityCommand.make({ input: { id: activity.id } }),
      ])
    );

    yield* showExitToast(exit, {
      success: "Activity unarchived",
      failure: "Couldn't unarchive activity",
      errorMessages: notFoundMessages,
    });
  }),
});

const deleteActivityAction = defineAction<Activity>({
  id: "activity.delete",
  label: { short: "Delete", full: "Delete activity" },
  icon: Icons.Delete,
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteActivityCommand),
  run: Effect.fnUntraced(function* (activity, { workspace }) {
    const isConfirmed = yield* askConfirmation({
      title: `Delete ${activity.name}`,
      description: "Deleted activities are permanently lost.",
      confirmLabel: "Delete activity",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      pushCommands([DeleteActivityCommand.make({ input: { id: activity.id } })])
    );

    yield* showExitToast(exit, {
      failure: "Couldn't delete activity",
      errorMessages: {
        ...notFoundMessages,
        "activity/ActivityInUseError":
          "This activity has time entries. Archive it instead.",
      },
    });

    if (Exit.isSuccess(exit)) {
      yield* navigateAwayFrom(
        {
          to: "/$workspaceSlug/activities/$activityId",
          params: { workspaceSlug: workspace.slug, activityId: activity.id },
        },
        {
          to: "/$workspaceSlug/activities",
          params: { workspaceSlug: workspace.slug },
          replace: true,
        }
      );
    }
  }),
});

export const activityActions: ReadonlyArray<Action<Activity>> = [
  archiveActivityAction,
  unarchiveActivityAction,
  deleteActivityAction,
];
