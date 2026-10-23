import { generateUUID, WorkspaceId } from "@recount/kernel";

export type WorkspaceFixture = ReturnType<typeof makeWorkspaceFixture>;

/** Construct only a Workspace; people and authority are explicit. */
export const makeWorkspaceFixture = (
  options: {
    readonly name?: string;
    readonly slug?: string;
  } = {}
) => {
  const id = WorkspaceId.make(generateUUID());

  return {
    _tag: "Workspace" as const,
    id,
    name: options.name ?? "Test workspace",
    slug: options.slug ?? `test-${id}`,
  };
};
