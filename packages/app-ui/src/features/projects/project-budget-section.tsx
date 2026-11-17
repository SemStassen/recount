import {
  isProjectBudgetOverspent,
  projectBurnSpent,
} from "@recount/domain/budget";
import type { ProjectId } from "@recount/kernel";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal, Option } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { ProjectBudgetMeter } from "#components/project-budget-meter.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";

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
});

interface ProjectBudgetSectionProps {
  readonly projectId: ProjectId;
}

export function ProjectBudgetSection({ projectId }: ProjectBudgetSectionProps) {
  const billing = useWorkspaceAtomSuspense(getViewableBillingQuery);
  const projectBurns = useWorkspaceAtomSuspense(getViewableProjectBurnsQuery);

  const projectBurnOption = Option.flatMapNullishOr(
    projectBurns,
    (projectBurnByProject) => projectBurnByProject.get(projectId)
  );

  if (Option.isNone(billing) || Option.isNone(projectBurnOption)) {
    return null;
  }

  const { format } = makeMoneyFormat(billing.value.settings.currency);

  const projectBurn = projectBurnOption.value;
  const spent = projectBurnSpent(projectBurn);

  const isOverspent = isProjectBudgetOverspent({
    budget: projectBurn.budget,
    spent,
  });

  return (
    <section {...stylex.props(styles.card)}>
      <div {...stylex.props(styles.row)}>
        <h2 {...stylex.props(styles.title)}>Budget</h2>
        {projectBurn.budget != null && (
          <div {...stylex.props(styles.budgetAmount)}>
            {format(projectBurn.budget)}
          </div>
        )}
      </div>
      <div {...stylex.props(styles.row)}>
        <p {...stylex.props(styles.spentAmount)}>
          {format(spent)}{" "}
          <span {...stylex.props(styles.spentLabel)}>spent</span>
        </p>
        {projectBurn.budget != null && (
          <p
            {...stylex.props(
              styles.remaining,
              isOverspent && styles.remainingOverspent
            )}
          >
            {isOverspent
              ? `${format(BigDecimal.subtract(spent, projectBurn.budget))} over`
              : `${format(BigDecimal.subtract(projectBurn.budget, spent))} left`}
          </p>
        )}
      </div>
      {projectBurn.budget != null && (
        <ProjectBudgetMeter
          budget={projectBurn.budget}
          spent={spent}
          size="large"
        />
      )}
      <p {...stylex.props(styles.breakdown)}>
        Time {format(projectBurn.timeAtHourlyRate)} ·{" "}
        {formatDuration(projectBurn.trackedDuration)} tracked
      </p>
      <p {...stylex.props(styles.breakdown)}>
        Spend {format(projectBurn.spend)}
        {!BigDecimal.isZero(projectBurn.estimatedSpend) &&
          `, of which ${format(projectBurn.estimatedSpend)} estimated from hours`}
      </p>
    </section>
  );
}
