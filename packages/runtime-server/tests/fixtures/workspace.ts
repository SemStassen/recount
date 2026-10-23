import { Workspace } from "@recount/domain/workspace";
import { generateUUID, Slug, WorkspaceId } from "@recount/kernel";

/** Construct only a Workspace; people and authority are explicit. */
export const makeWorkspaceFixture = ({
  name = "Test workspace",
  slug,
}: {
  readonly name?: string;
  readonly slug?: string;
} = {}) => {
  const id = WorkspaceId.make(generateUUID());

  return Workspace.make({ id, name, slug: Slug.make(slug ?? `test-${id}`) });
};
