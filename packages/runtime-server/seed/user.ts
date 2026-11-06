import { Database, usersTable } from "@recount/db";
import { User, UserFullName } from "@recount/domain/identity";
import { EmailAddress, generateUuid, UserId } from "@recount/kernel";
import { Effect } from "effect";

/** Store a User with no memberships; the email is verified unless the test says otherwise. */
export const seedUser = Effect.fnUntraced(function* ({
  fullName = "Test user",
  email,
  emailVerified = true,
}: {
  readonly fullName?: string;
  readonly email?: string;
  readonly emailVerified?: boolean;
} = {}) {
  const database = yield* Database;
  const id = UserId.make(generateUuid());

  const user = User.make({
    id,
    fullName: UserFullName.make(fullName),
    email: EmailAddress.make(email ?? `${id}@example.test`),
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
