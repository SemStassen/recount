import { Context } from "effect";

import type {
  SessionId,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "./ids.ts";
import type { WorkspacePermission } from "./permission.ts";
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
  /**
   * When present (for example on an external grant), narrows effective permissions
   * to the intersection of the Workspace Role and this set. Absent means full role authority.
   */
  readonly grantedPermissions?: ReadonlySet<WorkspacePermission>;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}
