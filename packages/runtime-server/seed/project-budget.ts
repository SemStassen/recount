import { Database, projectBudgetsTable } from "@recount/db";
import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "@recount/domain/billing";
import type { Project } from "@recount/domain/project";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ProjectBudgetRow } from "#capabilities/billing/adapters";

export const seedProjectBudget = Effect.fnUntraced(function* ({
  workspace,
  project,
  amount,
}: {
  readonly workspace: Workspace;
  readonly project: Project;
  readonly amount: string;
}) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const projectBudget = ProjectBudget.make({
    projectId: project.id,
    amount: yield* Schema.decodeEffect(ProjectBudgetAmountFromString)(amount),
  });

  const row = yield* Schema.encodeEffect(ProjectBudgetRow)(projectBudget);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(projectBudgetsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return projectBudget;
});
