import { Database, projectBudgetsTable } from "@recount/db";
import { makeProjectBudgetFixture } from "@recount/domain/fixtures/project-budget";
import type { ProjectBudgetFixtureInput } from "@recount/domain/fixtures/project-budget";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ProjectBudgetRow } from "#capabilities/budget/adapters";

/** Store a Project Budget in a Workspace through the row schema of its repository. Unset fields take the defaults of `makeProjectBudgetFixture`. */
export const seedProjectBudget = Effect.fnUntraced(function* ({
  workspace,
  ...input
}: { readonly workspace: Workspace } & ProjectBudgetFixtureInput) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const projectBudget = makeProjectBudgetFixture(input);

  const row = yield* Schema.encodeEffect(ProjectBudgetRow)(projectBudget);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(projectBudgetsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return projectBudget;
});
