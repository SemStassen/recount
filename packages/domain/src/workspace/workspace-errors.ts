import { Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export class WorkspaceNotFoundError extends Schema.TaggedError<WorkspaceNotFoundError>()(
  "workspace/WorkspaceNotFoundError",
  { workspaceId: WorkspaceId }
) {}

export class WorkspaceSlugTakenError extends Schema.TaggedError<WorkspaceSlugTakenError>()(
  "workspace/WorkspaceSlugTakenError",
  { slug: Slug }
) {}
