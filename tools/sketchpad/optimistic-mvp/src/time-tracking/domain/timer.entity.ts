import { Schema } from "effect";

import { EntitySchema, TrackedTimeId } from "../core";

export class Timer extends EntitySchema.Class<Timer>("Timer")({
  id: EntitySchema.UuidV7Create(TrackedTimeId),
  startedAt: EntitySchema.Field({
    entity: Schema.Date,
    create: Schema.Date,
  }),
}) {}
