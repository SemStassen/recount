import { Context } from "effect";

import type {
  SessionId,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "./ids.ts";
import type { EmailAddress, WorkspaceRole } from "./primitives.ts";

export interface UserActorShape {
  readonly sessionId: SessionId;
  readonly userId: UserId;
  readonly fullName: string;
  readonly email: EmailAddress;
  readonly emailVerified: boolean;
}

export class UserActor extends Context.Service<UserActor, UserActorShape>()(
  "@recount/kernel/UserActor"
) {}

export interface WorkspaceActorShape {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly role: WorkspaceRole;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}
