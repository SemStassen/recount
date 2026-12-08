import {
  durationAtHourlyRate,
  effectiveHourlyRate,
} from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import {
  isProjectBudgetOverspent,
  ProjectBudgetBurn,
  burnTotalsSpent,
} from "@recount/domain/budget";
import type { BurnTotals, ProjectBudgetAmount } from "@recount/domain/budget";
import type { ProjectView } from "@recount/protocol/rpc/project";
import { Badge } from "@recount/ui/badge";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal, Duration, Option } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { formatDuration, formatLongMonthYear } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { ProjectBudgetMeter } from "./project-budget-meter.tsx";

type MoneyFormat = ReturnType<typeof makeMoneyFormat>;

function formatAmountWithHours(
  amount: BigDecimal.BigDecimal,
  hourlyRate: HourlyRateAmount | null,
  moneyFormat: MoneyFormat
) {
  const duration =
    hourlyRate === null ? null : durationAtHourlyRate(amount, hourlyRate);

  if (duration === null) {
    return moneyFormat.format(amount);
  }

  const roundedMinutes = Math.round(Duration.toMinutes(duration));

  if (roundedMinutes <= 0) {
    return moneyFormat.format(amount);
  }

  return `${moneyFormat.format(amount)} (${formatDuration(Duration.minutes(roundedMinutes))})`;
}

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
  row: {
    gap: $spacing[4],
    alignItems: "baseline",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  title: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  budgetAmount: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  spentAmount: {
    margin: 0,
    fontSize: $fontSize.xl,
    fontWeight: $fontWeight.medium,
  },
  spentLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.regular,
  },
  remaining: {
    margin: 0,
    fontWeight: $fontWeight.medium,
  },
  remainingOverspent: {
    color: $color.destructive,
  },
  breakdown: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  titleGroup: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

interface BurnSummaryProps {
  readonly budget: ProjectBudgetAmount | null;
  readonly total: BurnTotals;
  readonly hourlyRate: HourlyRateAmount | null;
  readonly moneyFormat: MoneyFormat;
}

function BurnSummary({
  budget,
  total,
  hourlyRate,
  moneyFormat,
}: BurnSummaryProps) {
  const spent = burnTotalsSpent(total);

  const isOverspent =
    budget !== null && isProjectBudgetOverspent({ budget, spent });

  return (
    <>
      <div {...stylex.props(styles.row)}>
        <p {...stylex.props(styles.spentAmount)}>
          {moneyFormat.format(spent)}{" "}
          <span {...stylex.props(styles.spentLabel)}>spent</span>
        </p>
        {budget !== null && (
          <p
            {...stylex.props(
              styles.remaining,
              isOverspent && styles.remainingOverspent
            )}
          >
            {isOverspent
              ? `${formatAmountWithHours(BigDecimal.subtract(spent, budget), hourlyRate, moneyFormat)} over`
              : `${formatAmountWithHours(BigDecimal.subtract(budget, spent), hourlyRate, moneyFormat)} left`}
          </p>
        )}
      </div>
      {budget !== null && (
        <ProjectBudgetMeter budget={budget} spent={spent} size="large" />
      )}
      <p {...stylex.props(styles.breakdown)}>
        {moneyFormat.format(total.time.atHourlyRate)} ·{" "}
        {formatDuration(total.time.duration)} tracked
      </p>
      <p {...stylex.props(styles.breakdown)}>
        Spend {moneyFormat.format(total.spend.exact)}
        {!BigDecimal.isZero(total.spend.estimated) &&
          ` + ${moneyFormat.format(total.spend.estimated)} estimated from hours`}
      </p>
    </>
  );
}

interface ProjectBudgetSectionProps {
  readonly project: ProjectView;
}

export function ProjectBudgetSection({ project }: ProjectBudgetSectionProps) {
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

  const hourlyRate = effectiveHourlyRate(billing.value.hourlyRates, {
    projectId: project.id,
    clientId: project.clientId,
  });

  const { total, budget } = maybeProjectBurn.value;

  if (budget === null) {
    return (
      <section {...stylex.props(styles.card)}>
        <h2 {...stylex.props(styles.title)}>Budget</h2>
        <BurnSummary
          budget={null}
          total={total}
          hourlyRate={hourlyRate}
          moneyFormat={moneyFormat}
        />
      </section>
    );
  }

  return ProjectBudgetBurn.match(budget, {
    Fixed: ({ amount }) => (
      <section {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.row)}>
          <h2 {...stylex.props(styles.title)}>Budget</h2>
          <div {...stylex.props(styles.budgetAmount)}>
            {formatAmountWithHours(amount, hourlyRate, moneyFormat)}
          </div>
        </div>
        <BurnSummary
          budget={amount}
          total={total}
          hourlyRate={hourlyRate}
          moneyFormat={moneyFormat}
        />
      </section>
    ),
    UpcomingRetainer: ({ amount, startMonth }) => (
      <section {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.row)}>
          <h2 {...stylex.props(styles.title)}>Retainer</h2>
          <div {...stylex.props(styles.budgetAmount)}>
            {formatAmountWithHours(amount, hourlyRate, moneyFormat)} every month
          </div>
        </div>
        <p {...stylex.props(styles.breakdown)}>
          Starts in {formatLongMonthYear(startMonth)}
        </p>
      </section>
    ),
    ActiveRetainer: ({ amount, currentPeriod }) => (
      <section {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.row)}>
          <div {...stylex.props(styles.titleGroup)}>
            <h2 {...stylex.props(styles.title)}>Retainer</h2>
            <Badge>{formatLongMonthYear(currentPeriod.month)}</Badge>
          </div>
          <div {...stylex.props(styles.budgetAmount)}>
            {formatAmountWithHours(amount, hourlyRate, moneyFormat)} every month
          </div>
        </div>
        <BurnSummary
          budget={amount}
          total={currentPeriod.total}
          hourlyRate={hourlyRate}
          moneyFormat={moneyFormat}
        />
      </section>
    ),
  });
}
