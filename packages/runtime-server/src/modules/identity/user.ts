import { Email, generateUUID, UserId } from "@recount/kernel";
import * as S from "effect/Schema";

export type User = typeof User.Type;
export const User = S.Struct({
  id: UserId,
  fullName: S.NonEmptyString,
  email: Email,
  emailVerified: S.Boolean,
});

export type UserCreate = typeof UserCreate.Type;
export const UserCreate = S.Struct({
  fullName: User.fields.fullName,
  email: User.fields.email,
});

export type UserUpdate = typeof UserUpdate.Type;
export const UserUpdate = S.Struct({
  fullName: S.optionalKey(User.fields.fullName),
});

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
