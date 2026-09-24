import { Email, UserId } from "@recount/kernel";
import { Schema } from "effect";

export const User = Schema.Struct({
  id: UserId,
  fullName: Schema.NonEmptyString,
  email: Email,
  emailVerified: Schema.Boolean,
});

export type User = typeof User.Type;
