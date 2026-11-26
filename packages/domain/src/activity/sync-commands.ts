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
  {
    lane: "sync",
    access: workspaceMembersWith("manageActivities"),
    rejects: [],
    success: Activity,
  }
);

export type CreateActivityCommand = typeof CreateActivityCommand.Type;

export const UpdateActivityCommand = WorkspaceCommand(
  "activity/UpdateActivity",
  {
    activityId: ActivityId,
    patch: ActivityPatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityNotFoundError],
    success: Activity,
  }
);

export type UpdateActivityCommand = typeof UpdateActivityCommand.Type;

export const DeleteActivityCommand = WorkspaceCommand(
  "activity/DeleteActivity",
  {
    activityId: ActivityId,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityInUseError, ActivityNotFoundError],
    success: Schema.Void,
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
    lane: "sync",
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityNotFoundError],
    success: Activity,
  }
);

export type ArchiveActivityCommand = typeof ArchiveActivityCommand.Type;

export const UnarchiveActivityCommand = WorkspaceCommand(
  "activity/UnarchiveActivity",
  { activityId: ActivityId },
  {
    lane: "sync",
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityNotFoundError],
    success: Activity,
  }
);

export type UnarchiveActivityCommand = typeof UnarchiveActivityCommand.Type;
