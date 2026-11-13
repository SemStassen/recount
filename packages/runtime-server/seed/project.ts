import { Database, projectsTable } from "@recount/db";
import type { Client } from "@recount/domain/client";
import { Project, ProjectName, projectDefaults } from "@recount/domain/project";
import type { Workspace } from "@recount/domain/workspace";
import {
  generateUuid,
  HexColor,
  ProjectId,
  Transaction,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ProjectRow } from "#capabilities/project/adapters";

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
  const transaction = yield* Transaction;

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

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(projectsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return project;
});
