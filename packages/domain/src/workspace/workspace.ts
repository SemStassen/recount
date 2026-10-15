import { Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: Schema.Trimmed.check(Schema.isMinLength(1)),
  slug: Slug,
});

export type Workspace = typeof Workspace.Type;

export const WorkspacePatch = Schema.Struct({
  name: Schema.optionalKey(Workspace.fields.name),
});

export type WorkspacePatch = typeof WorkspacePatch.Type;

export function updateWorkspace(
  workspace: Workspace,
  patch: WorkspacePatch
): Workspace {
  return Workspace.make({ ...workspace, ...patch });
}
