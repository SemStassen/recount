import type { WorkspaceMemberId } from "@recount/core";
import { Context } from "effect";

export interface WorkspaceMemberContextShape {
  readonly workspaceMemberId: WorkspaceMemberId;
}

export class WorkspaceMemberContext extends Context.Service<
  WorkspaceMemberContext,
  WorkspaceMemberContextShape
>()("@recount/runtime-server/WorkspaceMemberContext") {}
