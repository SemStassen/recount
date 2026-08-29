import { Slug } from "@recount/kernel";
import { Schema } from "effect";

export class WorkspaceSlugReservedError extends Schema.TaggedError<WorkspaceSlugReservedError>()(
  "workspace/WorkspaceSlugReservedError",
  { slug: Slug }
) {}
