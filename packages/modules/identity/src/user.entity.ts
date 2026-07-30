import { Email, EntitySchema, UserId } from "@recount/kernel";
import { Schema } from "effect";

export class User extends EntitySchema.Class<User>("User")({
  id: EntitySchema.UuidV7Create(UserId),
  fullName: EntitySchema.Field({
    entity: Schema.NonEmptyString,
    create: Schema.String,
    patch: Schema.optionalKey(Schema.String),
  }),
  email: EntitySchema.Field({
    entity: Email,
    create: Email,
    patch: Schema.optionalKey(Email),
  }),
  emailVerified: Schema.Boolean,
}) {}
