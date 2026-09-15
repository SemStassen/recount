import { Email, generateUUID, UserId } from "@recount/kernel";
import { Schema } from "effect";

export const User = Schema.Struct({
  id: UserId,
  fullName: Schema.NonEmptyString,
  email: Email,
  emailVerified: Schema.Boolean,
});

export type User = typeof User.Type;

export const UserCreate = Schema.Struct({
  fullName: User.fields.fullName,
  email: User.fields.email,
});

export type UserCreate = typeof UserCreate.Type;

export const UserUpdate = Schema.Struct({
  fullName: Schema.optionalKey(User.fields.fullName),
});

export type UserUpdate = typeof UserUpdate.Type;

export function createUser(data: UserCreate): User {
  return User.make({
    id: UserId.make(generateUUID()),
    fullName: data.fullName,
    email: data.email,
    emailVerified: false,
  });
}

export function updateUser(user: User, patch: UserUpdate): User {
  return User.make({
    id: user.id,
    fullName: patch.fullName ?? user.fullName,
    email: user.email,
    emailVerified: user.emailVerified,
  });
}
