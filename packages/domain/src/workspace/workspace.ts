import { FileId, Slug, Text, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export const WorkspaceName = Text.check(Schema.isMinLength(1)).pipe(
  Schema.brand("WorkspaceName")
);

export type WorkspaceName = typeof WorkspaceName.Type;

export const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: WorkspaceName,
  slug: Slug,
  logoFileId: Schema.NullOr(FileId),
  timeZone: Schema.TimeZoneNamed,
});

export type Workspace = typeof Workspace.Type;

export const WorkspacePatch = Schema.Struct({
  name: Schema.optionalKey(Workspace.fields.name),
  logoFileId: Schema.optionalKey(Workspace.fields.logoFileId),
  timeZone: Schema.optionalKey(Workspace.fields.timeZone),
});

export type WorkspacePatch = typeof WorkspacePatch.Type;
