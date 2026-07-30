import type { RepositoryError } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

import type { Session } from "./session.entity";

interface SessionRepositoryShape {
  readonly insert: (
    session: typeof Session.entity.Type
  ) => Effect.Effect<typeof Session.entity.Type, RepositoryError.Unexpected>;
}

export class SessionRepository extends Context.Service<
  SessionRepository,
  SessionRepositoryShape
>()("@recount/identity/SessionRepository") {}
