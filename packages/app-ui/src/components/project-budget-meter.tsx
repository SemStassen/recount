import {
  isProjectBudgetOverspent,
  projectBudgetSpentShare,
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
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { BigDecimal } from "effect";

import { percentFormat } from "#lib/utils/percent-format.ts";

const styles = stylex.create({
  track: {
    minWidth: 80,
  },
  trackLarge: {
    height: $spacing[2],
  },
  valueOverspent: {
    color: $color.destructive,
  },
  indicatorOverspent: {
    backgroundColor: $color.destructive,
  },
  // The gradient spans the whole budget, so a colour always means the same share of it.
  indicatorWithinBudget: (spentShare: number) => ({
    backgroundImage: `linear-gradient(to right in oklch, ${$color.success} 70%, ${$color.warning} 90%)`,
    backgroundSize: `${100 / Math.max(spentShare, 0.01)}% 100%`,
  }),
});

// Meter clamps its formatted value to max; the raw value still shows a share past 100%.
const formatSpentShare = (_formattedValue: string, spentShare: number) =>
  percentFormat.format(spentShare);

interface ProjectBudgetMeterProps {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
  readonly size?: "small" | "large";
}

export function ProjectBudgetMeter({
  budget,
  spent,
  size = "small",
}: ProjectBudgetMeterProps) {
  const isOverspent = isProjectBudgetOverspent({ budget, spent });

  const spentShare = projectBudgetSpentShare({ budget, spent });

  return (
    <Meter value={spentShare} max={1} getAriaValueText={formatSpentShare}>
      <MeterLabel xstyle={a11yStyles.visuallyHidden}>Budget spent</MeterLabel>
      <MeterTrack
        xstyle={[styles.track, size === "large" && styles.trackLarge]}
      >
        <MeterIndicator
          xstyle={
            isOverspent
              ? styles.indicatorOverspent
              : styles.indicatorWithinBudget(spentShare)
          }
        />
      </MeterTrack>
      <MeterValue xstyle={isOverspent && styles.valueOverspent}>
        {formatSpentShare}
      </MeterValue>
    </Meter>
  );
}
