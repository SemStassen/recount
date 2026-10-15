import { EmailAddress, UserId } from "@recount/kernel";
import { Schema } from "effect";

export const User = Schema.Struct({
  id: UserId,
  fullName: Schema.NonEmptyString,
  email: EmailAddress,
  emailVerified: Schema.Boolean,
});

export type User = typeof User.Type;
