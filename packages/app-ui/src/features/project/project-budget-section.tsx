import {
  durationAtHourlyRate,
  effectiveHourlyRate,
} from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import {
  isProjectBudgetOverspent,
  ProjectBudgetRenewal,
  projectBurnSpent,
} from "@recount/domain/budget";
import type {
  ProjectBudgetAmount,
  ProjectBurn,
  RetainerPeriod,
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
import {
  listViewableProjectBurnsQuery,
  listViewableRetainerPeriodsQuery,
} from "#atoms/budget.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { formatDuration, formatMonth } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { ProjectBudgetMeter } from "./project-budget-meter.tsx";

type MoneyFormat = ReturnType<typeof makeMoneyFormat>;

/** An amount with the time it pays for at the Project's Hourly Rate, such as "€900.00 (9h)". */
function formatAmountWithHours(
  amount: BigDecimal.BigDecimal,
  hourlyRate: HourlyRateAmount | null,
  moneyFormat: MoneyFormat
) {
  if (hourlyRate === null || BigDecimal.isZero(hourlyRate)) {
    return moneyFormat.format(amount);
  }

  return `${moneyFormat.format(amount)} (${formatDuration(durationAtHourlyRate(amount, hourlyRate))})`;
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
  periodTitle: {
    margin: 0,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  earlierPeriods: {
    margin: 0,
    padding: 0,
    gap: $spacing[2],
    display: "grid",
    fontSize: $fontSize.sm,
    gridTemplateColumns: "1fr auto auto",
    listStyleType: "none",
  },
  earlierPeriod: {
    columnGap: $spacing[4],
    display: "grid",
    gridColumnEnd: -1,
    gridColumnStart: 1,
    gridTemplateColumns: "subgrid",
  },
  earlierPeriodBalance: {
    color: $color.mutedForeground,
    textAlign: "end",
  },
});

interface BudgetBalanceProps {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
  /** What is not spent is "left" while the budget still runs, and "unused" after. */
  readonly remainderLabel: "left" | "unused";
  readonly hourlyRate: HourlyRateAmount | null;
  readonly moneyFormat: MoneyFormat;
}

function BudgetBalance({
  budget,
  spent,
  remainderLabel,
  hourlyRate,
  moneyFormat,
}: BudgetBalanceProps) {
  if (isProjectBudgetOverspent({ budget, spent })) {
    return (
      <span {...stylex.props(styles.remainingOverspent)}>
        {formatAmountWithHours(
          BigDecimal.subtract(spent, budget),
          hourlyRate,
          moneyFormat
        )}{" "}
        over
      </span>
    );
  }

  return (
    <span>
      {formatAmountWithHours(
        BigDecimal.subtract(budget, spent),
        hourlyRate,
        moneyFormat
      )}{" "}
      {remainderLabel}
    </span>
  );
}

interface BurnSummaryProps {
  readonly budget: ProjectBudgetAmount | null;
  readonly burn: Pick<ProjectBurn, "time" | "spend">;
  readonly hourlyRate: HourlyRateAmount | null;
  readonly moneyFormat: MoneyFormat;
}

function BurnSummary({
  budget,
  burn,
  hourlyRate,
  moneyFormat,
}: BurnSummaryProps) {
  const spent = projectBurnSpent(burn);

  return (
    <>
      <div {...stylex.props(styles.row)}>
        <p {...stylex.props(styles.spentAmount)}>
          {moneyFormat.format(spent)}{" "}
          <span {...stylex.props(styles.spentLabel)}>spent</span>
        </p>
        {budget !== null && (
          <p {...stylex.props(styles.remaining)}>
            <BudgetBalance
              budget={budget}
              spent={spent}
              remainderLabel="left"
              hourlyRate={hourlyRate}
              moneyFormat={moneyFormat}
            />
          </p>
        )}
      </div>
      {budget !== null && (
        <ProjectBudgetMeter budget={budget} spent={spent} size="large" />
      )}
      <p {...stylex.props(styles.breakdown)}>
        {moneyFormat.format(burn.time.atHourlyRate)} ·{" "}
        {formatDuration(burn.time.duration)} tracked
      </p>
      <p {...stylex.props(styles.breakdown)}>
        Spend {moneyFormat.format(burn.spend.exact)}
        {!BigDecimal.isZero(burn.spend.estimated) &&
          ` + ${moneyFormat.format(burn.spend.estimated)} estimated from hours`}
      </p>
    </>
  );
}

interface RetainerPeriodsProps {
  readonly firstDay: string;
  /** Oldest first. Empty before the Retainer's first month. */
  readonly retainerPeriods: ReadonlyArray<RetainerPeriod>;
  readonly hourlyRate: HourlyRateAmount | null;
  readonly moneyFormat: MoneyFormat;
}

function RetainerPeriods({
  firstDay,
  retainerPeriods,
  hourlyRate,
  moneyFormat,
}: RetainerPeriodsProps) {
  if (!Array.isReadonlyArrayNonEmpty(retainerPeriods)) {
    return (
      <p {...stylex.props(styles.breakdown)}>
        Starts in {formatMonth(firstDay)}
      </p>
    );
  }

  const currentRetainerPeriod = Array.lastNonEmpty(retainerPeriods);
  const earlierRetainerPeriods = Array.initNonEmpty(retainerPeriods);

  return (
    <>
      <h3 {...stylex.props(styles.periodTitle)}>
        {formatMonth(currentRetainerPeriod.firstDay)}
      </h3>
      <BurnSummary
        budget={currentRetainerPeriod.amount}
        burn={currentRetainerPeriod}
        hourlyRate={hourlyRate}
        moneyFormat={moneyFormat}
      />
      {Array.isReadonlyArrayNonEmpty(earlierRetainerPeriods) && (
        <>
          <h3 {...stylex.props(styles.periodTitle)}>Earlier months</h3>
          <ul {...stylex.props(styles.earlierPeriods)}>
            {earlierRetainerPeriods.toReversed().map((retainerPeriod) => (
              <li
                key={retainerPeriod.firstDay}
                {...stylex.props(styles.earlierPeriod)}
              >
                <span>{formatMonth(retainerPeriod.firstDay)}</span>
                <span>
                  {moneyFormat.format(projectBurnSpent(retainerPeriod))} spent
                </span>
                <span {...stylex.props(styles.earlierPeriodBalance)}>
                  <BudgetBalance
                    budget={retainerPeriod.amount}
                    spent={projectBurnSpent(retainerPeriod)}
                    remainderLabel="unused"
                    hourlyRate={hourlyRate}
                    moneyFormat={moneyFormat}
                  />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

interface ProjectBudgetSectionProps {
  readonly project: ProjectView;
}

export function ProjectBudgetSection({ project }: ProjectBudgetSectionProps) {
  const billing = useWorkspaceQuerySuspense(getViewableBillingQuery);
  const projectBurns = useWorkspaceQuerySuspense(listViewableProjectBurnsQuery);

  const retainerPeriods = useWorkspaceQuerySuspense(
    listViewableRetainerPeriodsQuery
  );

  const maybeProjectBurn = Option.flatMapNullishOr(
    projectBurns,
    (projectBurnByProject) => projectBurnByProject.get(project.id)
  );

  if (
    Option.isNone(billing) ||
    Option.isNone(maybeProjectBurn) ||
    Option.isNone(retainerPeriods)
  ) {
    return null;
  }

  const moneyFormat = makeMoneyFormat(billing.value.settings.currency);

  const hourlyRate = effectiveHourlyRate(billing.value.hourlyRates, {
    projectId: project.id,
    clientId: project.clientId,
  });

  const projectBurn = maybeProjectBurn.value;

  if (projectBurn.budget === null) {
    return (
      <section {...stylex.props(styles.card)}>
        <h2 {...stylex.props(styles.title)}>Budget</h2>
        <BurnSummary
          budget={null}
          burn={projectBurn}
          hourlyRate={hourlyRate}
          moneyFormat={moneyFormat}
        />
      </section>
    );
  }

  const { amount, renewal } = projectBurn.budget;

  return ProjectBudgetRenewal.match(renewal, {
    Never: () => (
      <section {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.row)}>
          <h2 {...stylex.props(styles.title)}>Budget</h2>
          <div {...stylex.props(styles.budgetAmount)}>
            {formatAmountWithHours(amount, hourlyRate, moneyFormat)}
          </div>
        </div>
        <BurnSummary
          budget={amount}
          burn={projectBurn}
          hourlyRate={hourlyRate}
          moneyFormat={moneyFormat}
        />
      </section>
    ),
    Monthly: ({ firstDay }) => (
      <section {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.row)}>
          <h2 {...stylex.props(styles.title)}>Retainer</h2>
          <div {...stylex.props(styles.budgetAmount)}>
            {formatAmountWithHours(amount, hourlyRate, moneyFormat)} every month
          </div>
        </div>
        <RetainerPeriods
          firstDay={firstDay}
          retainerPeriods={retainerPeriods.value[project.id] ?? []}
          hourlyRate={hourlyRate}
          moneyFormat={moneyFormat}
        />
      </section>
    ),
  });
}
