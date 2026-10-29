import { generateUuid, ActivityId, TaggedCommand } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { Activity, ActivityPatch } from "./activity.ts";

export const CreateActivityCommand = TaggedCommand("activity/CreateActivity", {
  id: ActivityId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => ActivityId.make(generateUuid()))
    )
  ),
  name: Activity.fields.name,
});

export type CreateActivityCommand = typeof CreateActivityCommand.Type;

export const UpdateActivityCommand = TaggedCommand("activity/UpdateActivity", {
  id: ActivityId,
  patch: ActivityPatch,
});

export type UpdateActivityCommand = typeof UpdateActivityCommand.Type;

export const DeleteActivityCommand = TaggedCommand("activity/DeleteActivity", {
  id: ActivityId,
});

export type DeleteActivityCommand = typeof DeleteActivityCommand.Type;

export const ArchiveActivityCommand = TaggedCommand(
  "activity/ArchiveActivity",
  {
    id: ActivityId,
    archivedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  }
);

export type ArchiveActivityCommand = typeof ArchiveActivityCommand.Type;

export const UnarchiveActivityCommand = TaggedCommand(
  "activity/UnarchiveActivity",
  { id: ActivityId }
);

export type UnarchiveActivityCommand = typeof UnarchiveActivityCommand.Type;
