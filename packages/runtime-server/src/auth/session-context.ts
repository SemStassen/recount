import type { SessionId, UserId } from "@recount/kernel";
import { Context } from "effect";

export interface SessionContextShape {
  readonly session: {
    readonly id: SessionId;
  };
  readonly user: {
    readonly id: UserId;
  };
}

export class SessionContext extends Context.Service<
  SessionContext,
  SessionContextShape
>()("@recount/runtime-server/SessionContext") {}
