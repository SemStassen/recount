import { Database, projectsTable } from "@recount/db";
import type { Client } from "@recount/domain/client";
import { Project, ProjectName, projectDefaults } from "@recount/domain/project";
import type { Workspace } from "@recount/domain/workspace";
import type { WorkspaceId } from "@recount/kernel";
import { generateUUID, ProjectId } from "@recount/kernel";
import { Effect } from "effect";

/** Store a Project in a Workspace, optionally for one of its Clients; unset fields take the domain defaults. */
export const seedProject = Effect.fn("seedProject")(function* ({
  workspace,
  client,
  name = "Test project",
  ...overrides
}: {
  readonly workspace: Workspace;
  readonly client?: Client;
  readonly name?: string;
  readonly isBillable?: boolean;
}) {
  const database = yield* Database;

  const project = Project.make({
    ...projectDefaults,
    id: ProjectId.make(generateUUID()),
    clientId: client?.id ?? projectDefaults.clientId,
    name: ProjectName.make(name),
    ...overrides,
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
