import type { WorkspaceId, WorkspaceRole } from "@recount/core";
import { Context } from "effect";

export interface WorkspaceContextShape {
  readonly workspaceId: WorkspaceId;
  readonly role: WorkspaceRole;
}

export class WorkspaceContext extends Context.Service<
  WorkspaceContext,
  WorkspaceContextShape
>()("@recount/runtime-server/WorkspaceContext") {}
