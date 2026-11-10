import { FileId, Slug, WorkspaceId } from "@recount/kernel";
import { Effect, Schema } from "effect";

export const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: Schema.Trimmed.check(Schema.isMinLength(1)),
  slug: Slug,
  logoFileId: Schema.NullOr(FileId).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export type Workspace = typeof Workspace.Type;

export const WorkspacePatch = Schema.Struct({
  name: Schema.optionalKey(Workspace.fields.name),
  logoFileId: Schema.optionalKey(Schema.NullOr(FileId)),
});

export type WorkspacePatch = typeof WorkspacePatch.Type;
