import type { User } from "@recount/domain/identity";
import { generateUuid, SessionId, UserActor } from "@recount/kernel";

/** Derive session authority for a User without storing a session. */
export const makeUserActor = (
  user: User,
  {
    sessionId = SessionId.make(generateUuid()),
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
