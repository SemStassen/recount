import { Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: Schema.Trimmed.check(Schema.isMinLength(1)),
  slug: Slug,
  avatarKey: Schema.NullOr(Schema.String),
});

export type Workspace = typeof Workspace.Type;

export const WorkspacePatch = Schema.Struct({
  name: Schema.optionalKey(Workspace.fields.name),
  avatarKey: Schema.optionalKey(Workspace.fields.avatarKey),
});

export type WorkspacePatch = typeof WorkspacePatch.Type;
