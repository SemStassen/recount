import {
  durationAtHourlyRate,
  effectiveHourlyRate,
} from "@recount/domain/billing";
import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import {
  isProjectBudgetOverspent,
  ProjectBudgetBurn,
  burnTotalsSpent,
} from "@recount/domain/budget";
import type { BurnTotals, ProjectBudgetAmount } from "@recount/domain/budget";
import { addCalendarMonths } from "@recount/kernel";
import type { ProjectView } from "@recount/protocol/rpc/project";
import { Badge } from "@recount/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@recount/ui/card";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal, Duration, Option } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import {
  formatDuration,
  formatLongMonthYear,
  formatMonthFirstDay,
} from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { ProjectBudgetMeter } from "./project-budget-meter.tsx";

function formatHoursAtRate(
  amount: BigDecimal.BigDecimal,
  hourlyRate: HourlyRateAmount | null
) {
  const duration =
    hourlyRate === null ? null : durationAtHourlyRate(amount, hourlyRate);

  if (duration === null) {
    return null;
  }

  const roundedMinutes = Math.round(Duration.toMinutes(duration));

  if (roundedMinutes <= 0) {
    return null;
  }

  return formatDuration(Duration.minutes(roundedMinutes));
}

const styles = stylex.create({
  meta: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  summary: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  summaryRow: {
    gap: $spacing[4],
    alignItems: "baseline",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  spent: {
    margin: 0,
    fontSize: $fontSize.xl,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.semibold,
  },
  spentDetail: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.regular,
  },
  balance: {
    margin: 0,
    fontSize: $fontSize.sm,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
  balanceOverspent: {
    color: $color.destructive,
  },
  balanceHours: {
    color: $color.mutedForeground,
    fontWeight: $fontWeight.regular,
  },
  breakdownList: {
    margin: 0,
    gap: $spacing[6],
    display: "flex",
    flexWrap: "wrap",
    paddingBlockStart: $spacing[3],
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
  },
  breakdownItem: {
    gap: $spacing[0.5],
    display: "flex",
    flexDirection: "column",
  },
  breakdownLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  breakdownValue: {
    margin: 0,
    fontSize: $fontSize.sm,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
  breakdownDetail: {
    color: $color.mutedForeground,
    fontWeight: $fontWeight.regular,
  },
});

interface BudgetBalanceProps {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
  readonly hourlyRate: HourlyRateAmount | null;
  readonly currency: CurrencyCode;
}

function BudgetBalance({
  budget,
  spent,
  hourlyRate,
  currency,
}: BudgetBalanceProps) {
  const isOverspent = isProjectBudgetOverspent({ budget, spent });

  const balance = isOverspent
    ? BigDecimal.subtract(spent, budget)
    : BigDecimal.subtract(budget, spent);

  const hours = formatHoursAtRate(balance, hourlyRate);

  return (
    <p
      {...stylex.props(styles.balance, isOverspent && styles.balanceOverspent)}
    >
      {makeMoneyFormat(currency).format(balance)}{" "}
      {isOverspent ? "over" : "left"}
      {hours !== null && (
        <span {...stylex.props(styles.balanceHours)}> · {hours}</span>
      )}
    </p>
  );
}

interface SpendBreakdownProps {
  readonly spend: BurnTotals["spend"];
  readonly currency: CurrencyCode;
}

function SpendBreakdown({ spend, currency }: SpendBreakdownProps) {
  const moneyFormat = makeMoneyFormat(currency);

  if (BigDecimal.isZero(spend.estimated)) {
    return moneyFormat.format(spend.exact);
  }

  const estimated = (
    <span {...stylex.props(styles.breakdownDetail)}>
      {`${moneyFormat.format(spend.estimated)} estimated`}
    </span>
  );

  if (BigDecimal.isZero(spend.exact)) {
    return estimated;
  }

  return (
    <>
      {moneyFormat.format(spend.exact)}{" "}
      <span {...stylex.props(styles.breakdownDetail)}>+</span> {estimated}
    </>
  );
}

interface BurnSummaryProps {
  readonly budget: ProjectBudgetAmount | null;
  readonly total: BurnTotals;
  readonly hourlyRate: HourlyRateAmount | null;
  readonly currency: CurrencyCode;
}

function BurnSummary({
  budget,
  total,
  hourlyRate,
  currency,
}: BurnSummaryProps) {
  const moneyFormat = makeMoneyFormat(currency);
  const spent = burnTotalsSpent(total);

  return (
    <>
      <div {...stylex.props(styles.summary)}>
        <div {...stylex.props(styles.summaryRow)}>
          <p {...stylex.props(styles.spent)}>
            {moneyFormat.format(spent)}{" "}
            <span {...stylex.props(styles.spentDetail)}>
              {budget === null
                ? "spent"
                : `spent of ${moneyFormat.format(budget)}`}
            </span>
          </p>
          {budget !== null && (
            <BudgetBalance
              budget={budget}
              spent={spent}
              hourlyRate={hourlyRate}
              currency={currency}
            />
          )}
        </div>
        {budget !== null && (
          <ProjectBudgetMeter budget={budget} spent={spent} size="large" />
        )}
      </div>
      <dl {...stylex.props(styles.breakdownList)}>
        <div {...stylex.props(styles.breakdownItem)}>
          <dt {...stylex.props(styles.breakdownLabel)}>Time</dt>
          <dd {...stylex.props(styles.breakdownValue)}>
            {moneyFormat.format(total.time.atHourlyRate)}{" "}
            <span {...stylex.props(styles.breakdownDetail)}>
              · {formatDuration(total.time.duration)} tracked
            </span>
          </dd>
        </div>
        <div {...stylex.props(styles.breakdownItem)}>
          <dt {...stylex.props(styles.breakdownLabel)}>Spend</dt>
          <dd {...stylex.props(styles.breakdownValue)}>
            <SpendBreakdown spend={total.spend} currency={currency} />
          </dd>
        </div>
      </dl>
    </>
  );
}

interface ProjectBudgetCardProps {
  readonly project: ProjectView;
}

export function ProjectBudgetCard({ project }: ProjectBudgetCardProps) {
  const billing = useWorkspaceQuerySuspense(getViewableBillingQuery);
  const projectBurns = useWorkspaceQuerySuspense(listViewableProjectBurnsQuery);

  const maybeProjectBurn = Option.flatMapNullishOr(
    projectBurns,
    (projectBurnByProject) => projectBurnByProject.get(project.id)
  );

  if (Option.isNone(billing) || Option.isNone(maybeProjectBurn)) {
    return null;
  }

  const { currency } = billing.value.settings;

  const hourlyRate = effectiveHourlyRate(billing.value.hourlyRates, {
    projectId: project.id,
    clientId: project.clientId,
  });

  const { total, budget } = maybeProjectBurn.value;

  if (budget === null) {
    return (
      <Card render={<section />}>
        <CardHeader>
          <CardTitle>Budget</CardTitle>
          <span {...stylex.props(styles.meta)}>Not set</span>
        </CardHeader>
        <CardContent>
          <BurnSummary
            budget={null}
            total={total}
            hourlyRate={hourlyRate}
            currency={currency}
          />
        </CardContent>
      </Card>
    );
  }

  return ProjectBudgetBurn.match(budget, {
    Fixed: ({ amount }) => (
      <Card render={<section />}>
        <CardHeader>
          <CardTitle>Budget</CardTitle>
        </CardHeader>
        <CardContent>
          <BurnSummary
            budget={amount}
            total={total}
            hourlyRate={hourlyRate}
            currency={currency}
          />
        </CardContent>
      </Card>
    ),
    UpcomingRetainer: ({ amount, startMonth }) => (
      <Card render={<section />}>
        <CardHeader>
          <CardTitle>Retainer</CardTitle>
          <span {...stylex.props(styles.meta)}>
            Starts in {formatLongMonthYear(startMonth)}
          </span>
        </CardHeader>
        <CardContent>
          <p {...stylex.props(styles.spent)}>
            {makeMoneyFormat(currency).format(amount)}{" "}
            <span {...stylex.props(styles.spentDetail)}>every month</span>
          </p>
        </CardContent>
      </Card>
    ),
    ActiveRetainer: ({ amount, currentPeriod }) => (
      <Card render={<section />}>
        <CardHeader>
          <CardTitle>
            Retainer
            <Badge>{formatLongMonthYear(currentPeriod.month)}</Badge>
          </CardTitle>
          <span {...stylex.props(styles.meta)}>
            Renews{" "}
            {formatMonthFirstDay(addCalendarMonths(currentPeriod.month, 1))}
          </span>
        </CardHeader>
        <CardContent>
          <BurnSummary
            budget={amount}
            total={currentPeriod.total}
            hourlyRate={hourlyRate}
            currency={currency}
          />
        </CardContent>
      </Card>
    ),
  });
}
