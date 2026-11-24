import { Context, Option } from "effect";

import type {
  SessionId,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "./ids.ts";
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

export interface WorkspaceActorShape {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly role: WorkspaceRole;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}

/** Carries the Workspace actor re-verified inside the current transaction so captured services observe role changes. */
export const VerifiedWorkspaceActor = Context.Reference<
  Option.Option<WorkspaceActorShape>
>("@recount/kernel/VerifiedWorkspaceActor", {
  defaultValue: () => Option.none(),
});
