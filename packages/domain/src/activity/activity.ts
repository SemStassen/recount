import { ActivityId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

export const ActivityName = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("ActivityName")
);

export type ActivityName = typeof ActivityName.Type;

export const Activity = Schema.Struct({
  id: ActivityId,
  name: ActivityName,
  archivedAt: Schema.NullOr(Schema.DateTimeUtc).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export type Activity = typeof Activity.Type;

export const ActivityPatch = Schema.Struct({
  name: Schema.optionalKey(Activity.fields.name),
});

export type ActivityPatch = typeof ActivityPatch.Type;

export function updateActivity(
  activity: Activity,
  patch: ActivityPatch
): Activity {
  return Activity.make({ ...activity, ...patch });
}

export function archiveActivity(
  activity: Activity,
  archivedAt: DateTime.Utc
): Activity {
  return Activity.make({
    ...activity,
    archivedAt: activity.archivedAt ?? archivedAt,
  });
}

export function unarchiveActivity(activity: Activity): Activity {
  return Activity.make({ ...activity, archivedAt: null });
}
