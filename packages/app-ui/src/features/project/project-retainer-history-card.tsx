import {
  isProjectBudgetOverspent,
  ProjectBudgetBurn,
  burnTotalsSpent,
} from "@recount/domain/budget";
import type { ProjectView } from "@recount/protocol/rpc/project";
import { Card, CardContent, CardHeader, CardTitle } from "@recount/ui/card";
import {
  Collapsible,
  CollapsibleIndicator,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@recount/ui/collapsible";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, BigDecimal, Option } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { formatLongMonthYear } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { ProjectBudgetMeter } from "./project-budget-meter.tsx";

const styles = stylex.create({
  retainerPeriods: {
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    fontSize: $fontSize.sm,
    listStyleType: "none",
  },
  retainerPeriod: {
    gap: $spacing[1.5],
    display: "flex",
    flexDirection: "column",
    paddingBlockEnd: { default: $spacing[2.5], ":last-child": 0 },
    paddingBlockStart: { default: $spacing[2.5], ":first-child": 0 },
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: { default: 1, ":first-child": 0 },
  },
  summary: {
    gap: $spacing[3],
    display: "flex",
    justifyContent: "space-between",
  },
  balance: {
    color: $color.mutedForeground,
    fontVariantNumeric: "tabular-nums",
  },
  balanceOverspent: {
    color: $color.destructive,
  },
});

interface ProjectRetainerHistoryCardProps {
  readonly project: ProjectView;
}

export function ProjectRetainerHistoryCard({
  project,
}: ProjectRetainerHistoryCardProps) {
  const billing = useWorkspaceQuerySuspense(getViewableBillingQuery);
  const projectBurns = useWorkspaceQuerySuspense(listViewableProjectBurnsQuery);

  const maybeProjectBurn = Option.flatMapNullishOr(
    projectBurns,
    (projectBurnByProject) => projectBurnByProject.get(project.id)
  );

  if (Option.isNone(billing) || Option.isNone(maybeProjectBurn)) {
    return null;
  }

  const moneyFormat = makeMoneyFormat(billing.value.settings.currency);

  const { budget } = maybeProjectBurn.value;

  if (
    budget === null ||
    !ProjectBudgetBurn.isAnyOf(["ActiveRetainer"])(budget) ||
    !Array.isReadonlyArrayNonEmpty(budget.finishedPeriods)
  ) {
    return null;
  }

  return (
    <Card render={<section />}>
      <Collapsible defaultOpen={true}>
        <CardHeader>
          <CardTitle>
            <CollapsibleTrigger>
              Retainer history
              <CollapsibleIndicator />
            </CollapsibleTrigger>
          </CardTitle>
        </CardHeader>
        <CollapsiblePanel keepMounted={true}>
          <CardContent>
            <ul {...stylex.props(styles.retainerPeriods)}>
              {budget.finishedPeriods.map((retainerPeriod) => {
                const spent = burnTotalsSpent(retainerPeriod.total);

                const isOverspent = isProjectBudgetOverspent({
                  budget: budget.amount,
                  spent,
                });

                return (
                  <li
                    key={retainerPeriod.month}
                    {...stylex.props(styles.retainerPeriod)}
                  >
                    <div {...stylex.props(styles.summary)}>
                      <span>{formatLongMonthYear(retainerPeriod.month)}</span>
                      <span
                        {...stylex.props(
                          styles.balance,
                          isOverspent && styles.balanceOverspent
                        )}
                      >
                        {isOverspent
                          ? `${moneyFormat.format(BigDecimal.subtract(spent, budget.amount))} over`
                          : `${moneyFormat.format(BigDecimal.subtract(budget.amount, spent))} unused`}
                      </span>
                    </div>
                    <ProjectBudgetMeter
                      budget={budget.amount}
                      spent={spent}
                      size="small"
                    />
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </CollapsiblePanel>
      </Collapsible>
    </Card>
  );
}
