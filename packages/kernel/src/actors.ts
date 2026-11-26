import { Context, Schema } from "effect";

import { SessionId } from "./ids.ts";
import type { UserId, WorkspaceId, WorkspaceMemberId } from "./ids.ts";
import type { EmailAddress, WorkspaceRole } from "./primitives.ts";

interface UserActorShape {
  readonly sessionId: SessionId;
  readonly userId: UserId;
  readonly fullName: string;
  readonly email: EmailAddress;
  readonly emailVerified: boolean;
}

export class UserActor extends Context.Service<UserActor, UserActorShape>()(
  "@recount/kernel/UserActor"
) {}

/** The credential through which an actor acts. */
export const ActorVia = Schema.TaggedUnion({
  /** `desktopVersion` is the desktop build that sent the request, or null for a browser. */
  Session: {
    sessionId: SessionId,
    desktopVersion: Schema.NullOr(Schema.String),
  },
});

export type ActorVia = typeof ActorVia.Type;

export interface WorkspaceActorShape {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly role: WorkspaceRole;
  readonly via: ActorVia;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}
