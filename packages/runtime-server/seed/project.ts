import {
  Database,
  projectsTable,
  DatabaseScope,
  withDatabaseScope,
} from "@recount/db";
import type { Client } from "@recount/domain/client";
import { Project, ProjectName, projectDefaults } from "@recount/domain/project";
import { ProjectRow } from "@recount/domain/project/ports";
import type { Workspace } from "@recount/domain/workspace";
import type { WorkspaceId } from "@recount/kernel";
import { generateUuid, HexColor, ProjectId } from "@recount/kernel";
import { Effect, Schema } from "effect";

/** Store a Project in a Workspace through the row schema of its repository, optionally for one of its Clients. Other fields take the domain defaults. */
export const seedProject = Effect.fnUntraced(function* ({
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
    id: ProjectId.make(generateUuid()),
    clientId: client?.id ?? projectDefaults.clientId,
    name: ProjectName.make(name),
    isBillable,
    color: HexColor.make(color),
  });

  const row = yield* Schema.encodeEffect(ProjectRow)(project).pipe(
    Effect.orDie
  );

  yield* database.drizzle
    .insert(projectsTable)
    .values({
      id: row.id,
      workspaceId: workspace.id,
      clientId: row.clientId,
      name: row.name,
      isBillable: row.isBillable,
      color: row.color,
      summary: row.summary,
      archivedAt: row.archivedAt,
    } satisfies typeof ProjectRow.Encoded & {
      readonly workspaceId: WorkspaceId;
    })
    .execute()
    .pipe(
      withDatabaseScope(
        DatabaseScope.cases.Workspace.make({ workspaceId: workspace.id })
      )
    );

  return project;
});
