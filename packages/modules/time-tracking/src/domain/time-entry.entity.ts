import { EntitySchema, TrackedTimeId } from "@recount/core";
import { Schema } from "effect";

export class TimeEntry extends EntitySchema.Class<TimeEntry>("TimeEntry")({
  id: EntitySchema.Field({
    entity: TrackedTimeId,
  }),
  startedAt: EntitySchema.Field({
    entity: Schema.Date,
  }),
  stoppedAt: EntitySchema.Field({
    entity: Schema.Date,
    patch: Schema.optionalKey(Schema.NullOr(Schema.Date)),
  }),
}) {}
