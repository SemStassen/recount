import { Schema } from "effect";
import { Model } from "effect/unstable/schema";

const TimeEntryId = Schema.String.check(Schema.isUUID(7)).pipe(
  Schema.brand("TimeEntryId")
);

export class TimeEntry extends Model.Class<TimeEntry>("TimeEntry")({
  id: Model.UuidV7WithGenerate(TimeEntryId).pipe(
    Model.FieldExcept(["jsonUpdate"]),
    Model.fieldEvolve({
      jsonCreate: (v) => Schema.optionalKey(v),
    })
  ),
}) {}

export type TimeEntryJsonCreate = typeof TimeEntry.jsonCreate.Type;
export type TimeEntryInsert = typeof TimeEntry.insert.Type;
export type TimeEntryJsonUpdate = typeof TimeEntry.jsonUpdate.Type;
export type TimeEntryUpdate = typeof TimeEntry.update.Type;
export type TimeEntrySelect = typeof TimeEntry.select.Type;
export type TimeEntryJson = typeof TimeEntry.json.Type;
