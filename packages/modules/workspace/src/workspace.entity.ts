import {
  generateUUID,
  NonEmptyTrimmedString,
  Slug,
  WorkspaceId,
} from "@recount/kernel";
import * as S from "effect/Schema";

export type Workspace = typeof Workspace.Type;
export const Workspace = S.Struct({
  id: WorkspaceId,
  name: NonEmptyTrimmedString,
  slug: Slug,
});

export type WorkspaceCreate = typeof WorkspaceCreate.Type;
export const WorkspaceCreate = S.Struct({
  name: Workspace.fields.name,
  slug: Workspace.fields.slug,
});

export function createWorkspace(data: WorkspaceCreate): Workspace {
  return Workspace.make({
    id: WorkspaceId.make(generateUUID()),
    name: data.name,
    slug: data.slug,
  });
}
