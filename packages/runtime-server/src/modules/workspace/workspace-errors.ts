import { Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export class WorkspaceNotFoundError extends Schema.TaggedError<WorkspaceNotFoundError>()(
  "workspace/WorkspaceNotFoundError",
  { workspaceId: WorkspaceId }
) {}

export class WorkspaceSlugReservedError extends Schema.TaggedError<WorkspaceSlugReservedError>()(
  "workspace/WorkspaceSlugReservedError",
  { slug: Slug }
) {}
