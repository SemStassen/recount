import { Database, projectBudgetsTable } from "@recount/db";
import { makeProjectBudgetFixture } from "@recount/domain/fixtures/project-budget";
import type { ProjectBudgetFixtureInput } from "@recount/domain/fixtures/project-budget";
import type { Workspace } from "@recount/domain/workspace";
import type { ProjectId } from "@recount/kernel";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ProjectBudgetRow } from "#capabilities/budget/adapters";

/** Store a Project Budget in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeProjectBudgetFixture`. */
export const seedProjectBudget = Effect.fnUntraced(function* ({
  workspace,
  projectId,
  ...input
}: {
  readonly workspace: Workspace;
  readonly projectId: ProjectId;
} & ProjectBudgetFixtureInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const budget = makeProjectBudgetFixture(input);

  const row = yield* Schema.encodeEffect(ProjectBudgetRow)({
    projectId,
    budget,
  });

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(projectBudgetsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return budget;
});
