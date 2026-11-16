import type { ProjectBudgetAmount } from "@recount/domain/budget";
import { Meter, MeterBar, MeterLabel } from "@recount/ui/meter";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal } from "effect";

const percentFormat = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 0,
});

const styles = stylex.create({
  bar: {
    minWidth: 80,
  },
  overspent: {
    color: $color.destructive,
  },
  overspentBar: {
    backgroundColor: $color.destructive,
  },
  // The gradient spans the whole budget, so a colour always means the same share of it.
  withinBudget: (share: number) => ({
    backgroundImage: `linear-gradient(to right in oklch, ${$color.success} 70%, ${$color.warning} 90%)`,
    backgroundSize: `${100 / Math.max(share, 0.01)}% 100%`,
  }),
});

interface BudgetMeterProps {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
  readonly isOverspent: boolean;
}

/** Green to amber up to the whole budget; an overspent budget shows a full bar in the destructive tone. */
export function BudgetMeter({ budget, spent, isOverspent }: BudgetMeterProps) {
  const share =
    BigDecimal.toNumberUnsafe(spent) / BigDecimal.toNumberUnsafe(budget);

  // The meter stops at its maximum, so the text says how far past it the budget went.
  const shareText = percentFormat.format(share);

  return (
    <Meter value={Math.min(share, 1)} max={1} aria-valuetext={shareText}>
      <MeterLabel xstyle={a11yStyles.visuallyHidden}>Budget spent</MeterLabel>
      <MeterBar
        xstyle={styles.bar}
        indicatorXstyle={
          isOverspent ? styles.overspentBar : styles.withinBudget(share)
        }
      />
      <span {...stylex.props(isOverspent && styles.overspent)}>
        {shareText}
      </span>
    </Meter>
  );
}
