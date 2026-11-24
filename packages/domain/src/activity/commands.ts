import {
  ActivityId,
  generateUuid,
  workspaceMembersWith,
  WorkspaceCommand,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import {
  ActivityInUseError,
  ActivityNotFoundError,
} from "./activity-errors.ts";
import { Activity, ActivityPatch } from "./activity.ts";

export const CreateActivityCommand = WorkspaceCommand(
  "activity/CreateActivity",
  {
    activityId: ActivityId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => ActivityId.make(generateUuid()))
      )
    ),
    name: Activity.fields.name,
  },
  { access: workspaceMembersWith("manageActivities"), rejects: [] }
);

export type CreateActivityCommand = typeof CreateActivityCommand.Type;

export const UpdateActivityCommand = WorkspaceCommand(
  "activity/UpdateActivity",
  {
    activityId: ActivityId,
    patch: ActivityPatch,
  },
  {
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityNotFoundError],
  }
);

export type UpdateActivityCommand = typeof UpdateActivityCommand.Type;

export const DeleteActivityCommand = WorkspaceCommand(
  "activity/DeleteActivity",
  {
    activityId: ActivityId,
  },
  {
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityInUseError, ActivityNotFoundError],
  }
);

export type DeleteActivityCommand = typeof DeleteActivityCommand.Type;

export const ArchiveActivityCommand = WorkspaceCommand(
  "activity/ArchiveActivity",
  {
    activityId: ActivityId,
    archivedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityNotFoundError],
  }
);

export type ArchiveActivityCommand = typeof ArchiveActivityCommand.Type;

export const UnarchiveActivityCommand = WorkspaceCommand(
  "activity/UnarchiveActivity",
  { activityId: ActivityId },
  {
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityNotFoundError],
  }
);

export type UnarchiveActivityCommand = typeof UnarchiveActivityCommand.Type;

export const activitySyncCommands = [
  CreateActivityCommand,
  UpdateActivityCommand,
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
  DeleteActivityCommand,
] as const;
