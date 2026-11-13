import { FileId, Slug, WorkspaceId } from "@recount/kernel";
import { Effect, Schema } from "effect";

export const WorkspaceName = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("WorkspaceName")
);

export type WorkspaceName = typeof WorkspaceName.Type;

export const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: WorkspaceName,
  slug: Slug,
  logoFileId: Schema.NullOr(FileId).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export type Workspace = typeof Workspace.Type;

export const WorkspacePatch = Schema.Struct({
  name: Schema.optionalKey(Workspace.fields.name),
  // Not the entity field: its constructor default would fill a Patch that leaves it out.
  logoFileId: Schema.optionalKey(Schema.NullOr(FileId)),
});

export type WorkspacePatch = typeof WorkspacePatch.Type;
