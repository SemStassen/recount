import {
  isProjectBudgetOverspent,
  ProjectBudgetBurn,
  burnTotalsSpent,
} from "@recount/domain/budget";
import type { ProjectView } from "@recount/protocol/rpc/project";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, BigDecimal, Option } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { formatLongMonthYear } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

const styles = stylex.create({
  card: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[4],
    backgroundColor: $color.card,
    color: $color.cardForeground,
    display: "flex",
    flexDirection: "column",
  },
  title: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  retainerPeriods: {
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    fontSize: $fontSize.sm,
    listStyleType: "none",
  },
  retainerPeriod: {
    columnGap: $spacing[3],
    display: "grid",
    gridTemplateColumns: "1fr auto",
    paddingBlockEnd: { default: $spacing[2.5], ":last-child": 0 },
    paddingBlockStart: { default: $spacing[2.5], ":first-child": 0 },
    rowGap: $spacing[0.5],
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: { default: 1, ":first-child": 0 },
  },
  spent: {
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
    textAlign: "end",
  },
  balance: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
    gridColumnStart: 2,
    textAlign: "end",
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
    <section {...stylex.props(styles.card)}>
      <h2 {...stylex.props(styles.title)}>Retainer history</h2>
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
              <span>{formatLongMonthYear(retainerPeriod.month)}</span>
              <span {...stylex.props(styles.spent)}>
                {moneyFormat.format(spent)}
              </span>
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
            </li>
          );
        })}
      </ul>
    </section>
  );
}
