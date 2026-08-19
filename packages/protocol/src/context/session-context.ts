import type { SessionId, UserId } from "@recount/kernel";
import { Context } from "effect";

export interface SessionContextShape {
  readonly session: {
    readonly id: SessionId;
  };
  readonly user: {
    readonly id: UserId;
    readonly fullName: string;
  };
}

export class SessionContext extends Context.Service<
  SessionContext,
  SessionContextShape
>()("@recount/protocol/SessionContext") {}
