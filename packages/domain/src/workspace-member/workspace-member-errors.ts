import { WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

export class WorkspaceMemberNotFoundError extends Schema.TaggedError<WorkspaceMemberNotFoundError>()(
  "workspace-member/WorkspaceMemberNotFoundError",
  { workspaceMemberId: WorkspaceMemberId }
) {}

export class WorkspaceMemberNotImportedError extends Schema.TaggedError<WorkspaceMemberNotImportedError>()(
  "workspace-member/WorkspaceMemberNotImportedError",
  { workspaceMemberId: WorkspaceMemberId }
) {}
