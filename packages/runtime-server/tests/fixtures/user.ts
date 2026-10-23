import { usersTable } from "@recount/db";
import { User } from "@recount/domain/identity";
import {
  EmailAddress,
  generateUUID,
  SessionId,
  UserActor,
  UserId,
} from "@recount/kernel";

import { given } from "./given.ts";

/** Construct a User without persisting it or creating memberships. */
export const makeUserFixture = ({
  fullName = "Test user",
}: {
  readonly fullName?: string;
} = {}) => {
  const id = UserId.make(generateUUID());

  return User.make({
    id,
    fullName,
    email: EmailAddress.make(`${id}@example.test`),
    emailVerified: true,
  });
};

/** Derive session authority without persisting a User or session. */
export const makeUserActorFixture = (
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

export const givenUser = (user: User) => given(usersTable, user);
