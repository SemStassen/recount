import { isProjectBudgetOverspent } from "@recount/domain/budget";
import type { ProjectId } from "@recount/kernel";
import { Meter, MeterBar, MeterLabel } from "@recount/ui/meter";
import { a11yStyles } from "@recount/ui/mixins.stylex";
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
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";
import { percentFormat } from "#lib/utils/percent-format.ts";

import { getViewableProjectBurnsQuery } from "./project-burns-state.ts";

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
  bar: {
    height: $spacing[2],
  },
  barWithinBudget: {
    backgroundColor: $color.success,
  },
  barOverspent: {
    backgroundColor: $color.destructive,
  },
  trackedDuration: {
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

  if (Option.isNone(billing) || Option.isNone(projectBurns)) {
    return null;
  }

  const { format } = makeMoneyFormat(billing.value.settings.currency);
  const projectBurn = projectBurns.value.forProject(projectId);
  const isOverspent = isProjectBudgetOverspent(projectBurn);

  const spentShare =
    projectBurn.budget == null
      ? null
      : BigDecimal.toNumberUnsafe(projectBurn.spent) /
        BigDecimal.toNumberUnsafe(projectBurn.budget);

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
          {format(projectBurn.spent)}{" "}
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
              ? `${format(BigDecimal.subtract(projectBurn.spent, projectBurn.budget))} over`
              : `${format(BigDecimal.subtract(projectBurn.budget, projectBurn.spent))} left`}
            {" · "}
            {spentShare != null && percentFormat.format(spentShare)}
          </p>
        )}
      </div>
      <Meter value={spentShare === null ? 0 : Math.min(spentShare, 1)} max={1}>
        <MeterLabel xstyle={a11yStyles.visuallyHidden}>Budget spent</MeterLabel>
        <MeterBar
          xstyle={styles.bar}
          indicatorXstyle={
            isOverspent ? styles.barOverspent : styles.barWithinBudget
          }
        />
      </Meter>
      <p {...stylex.props(styles.trackedDuration)}>
        {formatDuration(projectBurn.trackedDuration)} tracked
      </p>
    </section>
  );
}
