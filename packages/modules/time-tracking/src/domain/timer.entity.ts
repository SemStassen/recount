import { EntitySchema, TrackedTimeId } from "@recount/core";
import { Schema } from "effect";

export class Timer extends EntitySchema.Class<Timer>("Timer")({
  id: EntitySchema.UuidV7Create(TrackedTimeId),
  startedAt: EntitySchema.Field({
    entity: Schema.Date,
    create: Schema.Date,
  }),
}) {}
