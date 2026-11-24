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
    id: ActivityId.pipe(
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
    id: ActivityId,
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
    id: ActivityId,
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
    id: ActivityId,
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
  { id: ActivityId },
  {
    access: workspaceMembersWith("manageActivities"),
    rejects: [ActivityNotFoundError],
  }
);

export type UnarchiveActivityCommand = typeof UnarchiveActivityCommand.Type;
