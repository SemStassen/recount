import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "@recount/domain/budget";
import { Schema } from "effect";

export const ProjectBudgetRow = Schema.Struct({
  ...ProjectBudget.fields,
  amount: ProjectBudgetAmountFromString,
});
