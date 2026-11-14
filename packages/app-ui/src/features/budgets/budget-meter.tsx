import type { BudgetHealth } from "@recount/domain/billing";
import { Meter, MeterBar, MeterLabel } from "@recount/ui/meter";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal } from "effect";

import type { ProjectCostBudget } from "./project-costs.ts";

const healthTones = {
  onTrack: "success",
  nearlySpent: "warning",
  overspent: "destructive",
} as const satisfies Record<BudgetHealth, string>;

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
});

interface BudgetMeterProps {
  readonly budget: ProjectCostBudget;
  readonly spent: BigDecimal.BigDecimal;
}

/** Fills up to the whole budget; an overspent budget shows a full bar in the destructive tone. */
export function BudgetMeter({ budget, spent }: BudgetMeterProps) {
  const share =
    BigDecimal.toNumberUnsafe(spent) / BigDecimal.toNumberUnsafe(budget.amount);

  // The meter stops at its maximum, so the text says how far past it the budget went.
  const shareText = percentFormat.format(share);

  return (
    <Meter value={Math.min(share, 1)} max={1} aria-valuetext={shareText}>
      <MeterLabel xstyle={a11yStyles.visuallyHidden}>Budget spent</MeterLabel>
      <MeterBar tone={healthTones[budget.health]} xstyle={styles.bar} />
      <span
        {...stylex.props(budget.health === "overspent" && styles.overspent)}
      >
        {shareText}
      </span>
    </Meter>
  );
}
