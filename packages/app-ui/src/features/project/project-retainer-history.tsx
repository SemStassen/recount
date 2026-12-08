import {
  isProjectBudgetOverspent,
  ProjectBurn,
  projectBurnSpent,
} from "@recount/domain/budget";
import type { RetainerPeriod } from "@recount/domain/budget";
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
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[3],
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
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
    fontSize: $fontSize.sm,
    listStyleType: "none",
  },
  retainerPeriod: {
    columnGap: $spacing[3],
    display: "grid",
    gridTemplateColumns: "1fr auto",
  },
  spent: {
    textAlign: "end",
  },
  balance: {
    color: $color.mutedForeground,
    gridColumnStart: 2,
    textAlign: "end",
  },
  balanceOverspent: {
    color: $color.destructive,
  },
});

interface RetainerPeriodRowProps {
  readonly retainerPeriod: RetainerPeriod;
  readonly moneyFormat: ReturnType<typeof makeMoneyFormat>;
}

function RetainerPeriodRow({
  retainerPeriod,
  moneyFormat,
}: RetainerPeriodRowProps) {
  const budget = retainerPeriod.amount;
  const spent = projectBurnSpent(retainerPeriod.total);
  const isOverspent = isProjectBudgetOverspent({ budget, spent });

  return (
    <li {...stylex.props(styles.retainerPeriod)}>
      <span>{formatLongMonthYear(retainerPeriod.month)}</span>
      <span {...stylex.props(styles.spent)}>{moneyFormat.format(spent)}</span>
      <span
        {...stylex.props(
          styles.balance,
          isOverspent && styles.balanceOverspent
        )}
      >
        {isOverspent
          ? `${moneyFormat.format(BigDecimal.subtract(spent, budget))} over`
          : `${moneyFormat.format(BigDecimal.subtract(budget, spent))} unused`}
      </span>
    </li>
  );
}

interface ProjectRetainerHistoryProps {
  readonly project: ProjectView;
}

export function ProjectRetainerHistory({
  project,
}: ProjectRetainerHistoryProps) {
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

  return ProjectBurn.match(maybeProjectBurn.value, {
    Unbudgeted: () => null,
    FixedBudget: () => null,
    UpcomingRetainer: () => null,
    ActiveRetainer: ({ finishedPeriods }) => {
      if (!Array.isReadonlyArrayNonEmpty(finishedPeriods)) {
        return null;
      }

      return (
        <section {...stylex.props(styles.card)}>
          <h2 {...stylex.props(styles.title)}>History</h2>
          <ul {...stylex.props(styles.retainerPeriods)}>
            {finishedPeriods.map((retainerPeriod) => (
              <RetainerPeriodRow
                key={retainerPeriod.month}
                retainerPeriod={retainerPeriod}
                moneyFormat={moneyFormat}
              />
            ))}
          </ul>
        </section>
      );
    },
  });
}
