import { projectsTable } from "@recount/db";
import type { Client } from "@recount/domain/client";
import { Project, ProjectName, projectDefaults } from "@recount/domain/project";
import type { Workspace } from "@recount/domain/workspace";
import { generateUUID, ProjectId } from "@recount/kernel";

import { given } from "./given.ts";

/** Construct a Project, optionally for a Client, without persisting it; `givenProject` places it in a Workspace. */
export const makeProjectFixture = ({
  client,
  name = "Test project",
}: {
  readonly client?: Client;
  readonly name?: string;
} = {}) =>
  Project.make({
    ...projectDefaults,
    id: ProjectId.make(generateUUID()),
    clientId: client?.id ?? null,
    name: ProjectName.make(name),
  });

export const givenProject = ({
  workspace,
  project,
}: {
  readonly workspace: Workspace;
  readonly project: Project;
}) => given(projectsTable, { ...project, workspaceId: workspace.id });
