import { Context } from "effect";

import type { SessionId, UserId } from "./ids";

export interface SessionContextShape {
  readonly sessionId: SessionId;
  readonly userId: UserId;
}

export class SessionContext extends Context.Service<
  SessionContext,
  SessionContextShape
>()("@recount/core/SessionContext") {}
