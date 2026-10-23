import {
  EmailAddress,
  generateUUID,
  SessionId,
  UserActor,
  UserId,
} from "@recount/kernel";

export type UserFixture = ReturnType<typeof makeUserFixture>;

/** Construct a User without persisting it or creating memberships. */
export const makeUserFixture = (
  options: {
    readonly fullName?: string;
  } = {}
) => {
  const id = UserId.make(generateUUID());

  return {
    _tag: "User" as const,
    id,
    fullName: options.fullName ?? "Test user",
    email: `${id}@example.test`,
    emailVerified: true,
  };
};

/** Derive session authority without persisting a User or session. */
export const makeUserActorFixture = (
  user: UserFixture,
  options: {
    readonly sessionId?: SessionId;
  } = {}
) =>
  UserActor.of({
    sessionId: options.sessionId ?? SessionId.make(generateUUID()),
    userId: user.id,
    fullName: user.fullName,
    email: EmailAddress.make(user.email),
    emailVerified: user.emailVerified,
  });
