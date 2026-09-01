import { Slug, WorkspaceId } from "@recount/kernel";
import * as S from "effect/Schema";

export const Workspace = S.Struct({
  id: WorkspaceId,
  name: S.Trimmed.check(S.isMinLength(1)),
  slug: Slug,
});
export type Workspace = typeof Workspace.Type;
