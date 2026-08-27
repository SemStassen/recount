import { Context } from "effect";

import type { WorkspaceId, WorkspaceMemberId } from "./ids.ts";
import type { WorkspaceRole } from "./primitives.ts";

export interface WorkspaceActorShape {
  workspaceId: WorkspaceId;
  workspaceMemberId: WorkspaceMemberId;
  role: WorkspaceRole;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}
