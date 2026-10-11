import { UuidGenerator, ActivityId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { Activity, ActivityPatch } from "./activity.ts";

export const CreateActivityCommand = Schema.Struct({
  id: ActivityId.pipe(
    Schema.withConstructorDefault(
      UuidGenerator.use((ids) =>
        ids.next.pipe(Effect.map((id) => ActivityId.make(id)))
      )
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

export const ArchiveActivityCommand = Schema.Struct({ id: ActivityId });

export type ArchiveActivityCommand = typeof ArchiveActivityCommand.Type;

export const UnarchiveActivityCommand = Schema.Struct({ id: ActivityId });

export type UnarchiveActivityCommand = typeof UnarchiveActivityCommand.Type;
