import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "@recount/domain/billing";
import { Schema } from "effect";

export const ProjectBudgetRow = Schema.Struct({
  ...ProjectBudget.fields,
  amount: ProjectBudgetAmountFromString,
});
