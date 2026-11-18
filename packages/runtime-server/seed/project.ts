import { Database, projectsTable } from "@recount/db";
import { makeProjectSeed } from "@recount/domain/seed/project";
import type { ProjectSeedInput } from "@recount/domain/seed/project";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ProjectRow } from "#capabilities/project/adapters";

/** Store a Project in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeProjectSeed`. */
export const seedProject = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & ProjectSeedInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const project = makeProjectSeed(input);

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
