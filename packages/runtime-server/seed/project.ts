import { Database, projectsTable } from "@recount/db";
import type { Client } from "@recount/domain/client";
import { Project, ProjectName, projectDefaults } from "@recount/domain/project";
import type { Workspace } from "@recount/domain/workspace";
import type { WorkspaceId } from "@recount/kernel";
import { generateUUID, HexColor, ProjectId } from "@recount/kernel";
import { Effect } from "effect";

/** Store a Project in a Workspace, optionally for one of its Clients. Other fields take the domain defaults. */
export const seedProject = Effect.fn("seedProject")(function* ({
  workspace,
  client,
  name = "Test project",
  isBillable = projectDefaults.isBillable,
  color = projectDefaults.color,
}: {
  readonly workspace: Workspace;
  readonly client?: Client;
  readonly name?: string;
  readonly isBillable?: boolean;
  readonly color?: string;
}) {
  const database = yield* Database;

  const project = Project.make({
    ...projectDefaults,
    id: ProjectId.make(generateUUID()),
    clientId: client?.id ?? projectDefaults.clientId,
    name: ProjectName.make(name),
    isBillable,
    color: HexColor.make(color),
  });

  yield* database.drizzle
    .insert(projectsTable)
    .values({
      id: project.id,
      workspaceId: workspace.id,
      clientId: project.clientId,
      name: project.name,
      isBillable: project.isBillable,
      color: project.color,
      summary: project.summary,
    } satisfies Project & { readonly workspaceId: WorkspaceId })
    .execute();

  return project;
});
