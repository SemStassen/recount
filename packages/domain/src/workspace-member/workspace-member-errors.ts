import { WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

export class WorkspaceMemberNotFoundError extends Schema.TaggedError<WorkspaceMemberNotFoundError>()(
  "workspace-member/WorkspaceMemberNotFoundError",
  { workspaceMemberId: WorkspaceMemberId }
) {}
