import { EmailAddress, UserId } from "@recount/kernel";
import { Schema } from "effect";

export const UserFullName = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("UserFullName")
);

export type UserFullName = typeof UserFullName.Type;

export const User = Schema.Struct({
  id: UserId,
  fullName: UserFullName,
  email: EmailAddress,
  emailVerified: Schema.Boolean,
});

export type User = typeof User.Type;
