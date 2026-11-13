import { WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

export class WorkspaceMemberNotFoundError extends Schema.TaggedError<WorkspaceMemberNotFoundError>()(
  "workspace-member/WorkspaceMemberNotFoundError",
  { workspaceMemberId: WorkspaceMemberId }
) {}

export class LastWorkspaceOwnerError extends Schema.TaggedError<LastWorkspaceOwnerError>()(
  "workspace-member/LastWorkspaceOwnerError",
  { workspaceMemberId: WorkspaceMemberId }
) {}
