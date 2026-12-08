import {
  isProjectBudgetOverspent,
  projectBudgetSpentRatio,
} from "@recount/domain/budget";
import type { ProjectBudgetAmount } from "@recount/domain/budget";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@recount/ui/meter";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { BigDecimal } from "effect";

import { percentFormat } from "#utils/percent-format.ts";

const styles = stylex.create({
  track: {
    minWidth: 80,
  },
  trackLarge: {
    height: $spacing[2],
  },
  value: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    fontVariantNumeric: "tabular-nums",
  },
  valueOverspent: {
    color: $color.destructive,
  },
  indicatorOverspent: {
    backgroundColor: $color.destructive,
  },
  // The gradient spans the whole budget, so a colour always means the same share of it.
  indicatorWithinBudget: (spentRatio: number) => ({
    backgroundImage: `linear-gradient(to right in oklch, ${$color.success} 70%, ${$color.warning} 90%)`,
    backgroundSize: `${100 / Math.max(spentRatio, 0.01)}% 100%`,
  }),
});

interface ProjectBudgetMeterProps {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
  readonly size: "small" | "large";
}

export function ProjectBudgetMeter({
  budget,
  spent,
  size,
}: ProjectBudgetMeterProps) {
  const isOverspent = isProjectBudgetOverspent({ budget, spent });

  const spentRatio = projectBudgetSpentRatio({ budget, spent });

  return (
    <Meter
      value={spentRatio}
      max={1}
      getAriaValueText={(_formattedValue, value) =>
        isOverspent
          ? `${percentFormat.format(value)}, over budget`
          : percentFormat.format(value)
      }
    >
      <MeterLabel xstyle={a11yStyles.visuallyHidden}>Budget spent</MeterLabel>
      <MeterTrack
        xstyle={[styles.track, size === "large" && styles.trackLarge]}
      >
        <MeterIndicator
          xstyle={
            isOverspent
              ? styles.indicatorOverspent
              : styles.indicatorWithinBudget(spentRatio)
          }
        />
      </MeterTrack>
      <MeterValue xstyle={[styles.value, isOverspent && styles.valueOverspent]}>
        {(_formattedValue, value) => percentFormat.format(value)}
      </MeterValue>
    </Meter>
  );
}
