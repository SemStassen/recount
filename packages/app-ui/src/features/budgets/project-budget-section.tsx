import { useAtomSet } from "@effect/atom-react";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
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
import { Link } from "@tanstack/react-router";
import { BigDecimal, Duration, Option } from "effect";

import { projectPropertiesPanelOpenAtom } from "#atoms/settings.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";

import { getViewableProjectBurnsQuery } from "./project-burns-state.ts";

const percentFormat = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 0,
});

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
  budget: {
    gap: $spacing[2],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    fontSize: $fontSize.sm,
  },
  spent: {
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
  overspent: {
    color: $color.destructive,
  },
  bar: {
    height: $spacing[2],
  },
  segments: (time: string, spend: string, timeShare: number) => ({
    backgroundImage: `linear-gradient(to right, ${time} ${timeShare * 100}%, ${spend} ${timeShare * 100}%)`,
  }),
  legend: {
    gap: $spacing[6],
    display: "flex",
    flexWrap: "wrap",
    fontSize: $fontSize.sm,
  },
  legendItem: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  dot: (color: string) => ({
    borderRadius: $radius.full,
    backgroundColor: color,
    height: 8,
    width: 8,
  }),
  hint: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});

interface ProjectBudgetSectionProps {
  readonly projectId: ProjectId;
}

export function ProjectBudgetSection({ projectId }: ProjectBudgetSectionProps) {
  const burns = useWorkspaceAtomSuspense(getViewableProjectBurnsQuery);
  const setPropertiesPanelOpen = useAtomSet(projectPropertiesPanelOpenAtom);

  if (Option.isNone(burns)) {
    return null;
  }

  const { format } = makeMoneyFormat(burns.value.currency);
  const burn = burns.value.forProject(projectId);

  const share =
    burn.budget == null
      ? null
      : BigDecimal.toNumberUnsafe(burn.spent) /
        BigDecimal.toNumberUnsafe(burn.budget);

  const timeColor = burn.isOverspent ? $color.destructive : $color.success;
  const spendColor = `color-mix(in oklch, ${timeColor} 45%, ${$color.background})`;

  const openBudgetField = () => {
    setPropertiesPanelOpen(true);
  };

  return (
    <section {...stylex.props(styles.card)}>
      <div {...stylex.props(styles.row)}>
        <h2 {...stylex.props(styles.title)}>Budget</h2>
        {burn.budget != null && (
          <div {...stylex.props(styles.budget)}>
            {format(burn.budget)}
            <Button variant="ghost" size="sm" onClick={openBudgetField}>
              Edit
            </Button>
          </div>
        )}
      </div>
      <div {...stylex.props(styles.row)}>
        <p {...stylex.props(styles.spent)}>
          {format(burn.spent)}{" "}
          <span {...stylex.props(styles.spentLabel)}>spent</span>
        </p>
        {burn.budget != null && (
          <p
            {...stylex.props(
              styles.remaining,
              burn.isOverspent && styles.overspent
            )}
          >
            {burn.isOverspent
              ? `${format(BigDecimal.subtract(burn.spent, burn.budget))} over`
              : `${format(BigDecimal.subtract(burn.budget, burn.spent))} left`}
            {" · "}
            {share != null && percentFormat.format(share)}
          </p>
        )}
      </div>
      {share != null && (
        <Meter
          value={Math.min(share, 1)}
          max={1}
          aria-valuetext={percentFormat.format(share)}
        >
          <MeterLabel xstyle={a11yStyles.visuallyHidden}>
            Budget spent
          </MeterLabel>
          <MeterBar
            xstyle={styles.bar}
            indicatorXstyle={styles.segments(
              timeColor,
              spendColor,
              BigDecimal.isZero(burn.spent)
                ? 1
                : BigDecimal.toNumberUnsafe(burn.timeAmount) /
                    BigDecimal.toNumberUnsafe(burn.spent)
            )}
          />
        </Meter>
      )}
      <div {...stylex.props(styles.legend)}>
        <span {...stylex.props(styles.legendItem)}>
          <span {...stylex.props(styles.dot(timeColor))} />
          Time {format(burn.timeAmount)} ·{" "}
          {formatDuration(burn.trackedDuration)}
        </span>
        <span {...stylex.props(styles.legendItem)}>
          <span {...stylex.props(styles.dot(spendColor))} />
          Spend {format(burn.spend)}
        </span>
      </div>
      {!BigDecimal.isZero(burn.estimatedSpend) && (
        <p {...stylex.props(styles.hint)}>
          {format(burn.estimatedSpend)} of spend is estimated from hours.
        </p>
      )}
      {!Duration.isZero(burn.unpricedDuration) && (
        <p {...stylex.props(styles.hint)}>
          {formatDuration(burn.unpricedDuration)} of tracked time has no hourly
          rate, so Time leaves it out.{" "}
          <Link from="/$workspaceSlug" to="/$workspaceSlug/settings/billing">
            Set a default rate
          </Link>
        </p>
      )}
      {burn.budget == null && (
        <div {...stylex.props(styles.row)}>
          <p {...stylex.props(styles.hint)}>
            Set a budget to see how much is left.
          </p>
          <Button variant="outline" size="sm" onClick={openBudgetField}>
            Set budget
          </Button>
        </div>
      )}
    </section>
  );
}
