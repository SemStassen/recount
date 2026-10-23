import { Database, usersTable } from "@recount/db";
import { User } from "@recount/domain/identity";
import {
  EmailAddress,
  generateUUID,
  SessionId,
  UserActor,
  UserId,
} from "@recount/kernel";
import { Effect } from "effect";

/** Store a User with no memberships. */
export const seedUser = Effect.fn("seedUser")(function* ({
  emailVerified,
  fullName = "Test user",
}: {
  readonly emailVerified: boolean;
  readonly fullName?: string;
}) {
  const database = yield* Database;
  const id = UserId.make(generateUUID());

  const user = User.make({
    id,
    fullName,
    email: EmailAddress.make(`${id}@example.test`),
    emailVerified,
  });

  yield* database.drizzle
    .insert(usersTable)
    .values({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      emailVerified: user.emailVerified,
    } satisfies User)
    .execute();

  return user;
});

/** Derive session authority for a User without storing a session. */
export const makeUserActor = (
  user: User,
  {
    sessionId = SessionId.make(generateUUID()),
  }: {
    readonly sessionId?: SessionId;
  } = {}
) =>
  UserActor.of({
    sessionId,
    userId: user.id,
    fullName: user.fullName,
    email: user.email,
    emailVerified: user.emailVerified,
  });
