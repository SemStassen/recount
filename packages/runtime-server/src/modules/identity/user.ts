import { UuidGenerator, UserId } from "@recount/kernel";
import { User } from "@recount/modules/identity";
import { Effect, Schema } from "effect";

export const UserCreate = Schema.Struct({
  fullName: User.fields.fullName,
  email: User.fields.email,
});

export type UserCreate = typeof UserCreate.Type;

export const UserUpdate = Schema.Struct({
  fullName: Schema.optionalKey(User.fields.fullName),
});

export type UserUpdate = typeof UserUpdate.Type;

export const createUser = Effect.fn("createUser")(function* (data: UserCreate) {
  const ids = yield* UuidGenerator;

  return User.make({
    ...data,
    id: UserId.make(yield* ids.next),
    emailVerified: false,
  });
});

export function updateUser(user: User, patch: UserUpdate): User {
  return User.make({ ...user, ...patch });
}
