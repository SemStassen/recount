import type {
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Context } from "effect";

export interface WorkspaceContextShape {
  readonly workspace: {
    readonly id: WorkspaceId;
  };
  readonly workspaceMember: {
    readonly id: WorkspaceMemberId;
    readonly role: WorkspaceRole;
  };
}

export class WorkspaceContext extends Context.Service<
  WorkspaceContext,
  WorkspaceContextShape
>()("@recount/runtime-server/WorkspaceContext") {}
