import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
  ProjectBudgetRenewal,
  RetainerFirstDay,
} from "@recount/domain/budget";
import { Schema, SchemaTransformation } from "effect";

/** A row stores its renewal as one nullable column: null means it never renews. */
export const ProjectBudgetRow = Schema.Struct({
  projectId: ProjectBudget.fields.projectId,
  amount: ProjectBudgetAmountFromString,
  renewalFirstDay: Schema.NullOr(RetainerFirstDay),
}).pipe(
  Schema.decodeTo(
    Schema.toType(ProjectBudget),
    SchemaTransformation.transform({
      decode: ({ renewalFirstDay, ...row }): ProjectBudget => ({
        ...row,
        renewal:
          renewalFirstDay === null
            ? ProjectBudgetRenewal.cases.Never.make({})
            : ProjectBudgetRenewal.cases.Monthly.make({
                firstDay: renewalFirstDay,
              }),
      }),
      encode: ({ renewal, ...projectBudget }) => ({
        ...projectBudget,
        renewalFirstDay: ProjectBudgetRenewal.match(renewal, {
          Never: () => null,
          Monthly: ({ firstDay }) => firstDay,
        }),
      }),
    })
  )
);
