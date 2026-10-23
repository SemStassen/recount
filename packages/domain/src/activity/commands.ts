import { generateUUID, ActivityId } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { Activity, ActivityPatch } from "./activity.ts";

export const CreateActivityCommand = Schema.Struct({
  id: ActivityId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => ActivityId.make(generateUUID()))
    )
  ),
  name: Activity.fields.name,
});

export type CreateActivityCommand = typeof CreateActivityCommand.Type;

export const UpdateActivityCommand = Schema.Struct({
  id: ActivityId,
  patch: ActivityPatch,
});

export type UpdateActivityCommand = typeof UpdateActivityCommand.Type;

export const DeleteActivityCommand = Schema.Struct({
  id: ActivityId,
});

export type DeleteActivityCommand = typeof DeleteActivityCommand.Type;

export const ArchiveActivityCommand = Schema.Struct({
  id: ActivityId,
  archivedAt: Schema.DateTimeUtc.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});

export type ArchiveActivityCommand = typeof ArchiveActivityCommand.Type;

export const UnarchiveActivityCommand = Schema.Struct({ id: ActivityId });

export type UnarchiveActivityCommand = typeof UnarchiveActivityCommand.Type;
