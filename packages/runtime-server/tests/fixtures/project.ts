import { Project, ProjectName, projectDefaults } from "@recount/domain/project";
import { generateUUID, ProjectId } from "@recount/kernel";

import type { ClientFixture } from "./client.ts";
import type { WorkspaceFixture } from "./workspace.ts";

export type ProjectFixture = ReturnType<typeof makeProjectFixture>;

/** Construct a Project in a Workspace, optionally for one of its Clients, without persisting it. */
export const makeProjectFixture = ({
  workspace,
  client,
  name = "Test project",
}: {
  readonly workspace: WorkspaceFixture;
  readonly client?: ClientFixture;
  readonly name?: string;
}) => ({
  _tag: "Project" as const,
  workspaceId: workspace.id,
  ...Project.make({
    ...projectDefaults,
    id: ProjectId.make(generateUUID()),
    clientId: client?.id ?? null,
    name: ProjectName.make(name),
  }),
});
