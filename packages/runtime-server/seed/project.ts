import { Database, projectsTable } from "@recount/db";
import { makeProjectFixture } from "@recount/domain/fixtures/project";
import type { ProjectFixtureInput } from "@recount/domain/fixtures/project";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ProjectRow } from "#capabilities/project/adapters";

/** Store a Project in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeProjectFixture`. */
export const seedProject = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & ProjectFixtureInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const project = makeProjectFixture(input);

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
