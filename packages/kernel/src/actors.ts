import { Context } from "effect";

import type {
  SessionId,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "./ids.ts";
import type { WorkspaceRole } from "./primitives.ts";

export interface SessionActorShape {
  readonly sessionId: SessionId;
  readonly userId: UserId;
  readonly userFullName: string;
}

export class SessionActor extends Context.Service<
  SessionActor,
  SessionActorShape
>()("@recount/kernel/SessionActor") {}

export interface WorkspaceActorShape {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly role: WorkspaceRole;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}
