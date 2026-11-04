import {
  AuthorizationError,
  generateUuid,
  ActivityId,
  TaggedCommand,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import {
  ActivityInUseError,
  ActivityNotFoundError,
} from "./activity-errors.ts";
import { Activity, ActivityPatch } from "./activity.ts";

export const CreateActivityCommand = TaggedCommand(
  "activity/CreateActivity",
  {
    id: ActivityId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => ActivityId.make(generateUuid()))
      )
    ),
    name: Activity.fields.name,
  },
  { permission: "manageActivities", rejects: [AuthorizationError] }
);

export type CreateActivityCommand = typeof CreateActivityCommand.Type;

export const UpdateActivityCommand = TaggedCommand(
  "activity/UpdateActivity",
  {
    id: ActivityId,
    patch: ActivityPatch,
  },
  {
    permission: "manageActivities",
    rejects: [AuthorizationError, ActivityNotFoundError],
  }
);

export type UpdateActivityCommand = typeof UpdateActivityCommand.Type;

export const DeleteActivityCommand = TaggedCommand(
  "activity/DeleteActivity",
  {
    id: ActivityId,
  },
  {
    permission: "manageActivities",
    rejects: [AuthorizationError, ActivityInUseError, ActivityNotFoundError],
  }
);

export type DeleteActivityCommand = typeof DeleteActivityCommand.Type;

export const ArchiveActivityCommand = TaggedCommand(
  "activity/ArchiveActivity",
  {
    id: ActivityId,
    archivedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    permission: "manageActivities",
    rejects: [AuthorizationError, ActivityNotFoundError],
  }
);

export type ArchiveActivityCommand = typeof ArchiveActivityCommand.Type;

export const UnarchiveActivityCommand = TaggedCommand(
  "activity/UnarchiveActivity",
  { id: ActivityId },
  {
    permission: "manageActivities",
    rejects: [AuthorizationError, ActivityNotFoundError],
  }
);

export type UnarchiveActivityCommand = typeof UnarchiveActivityCommand.Type;
