import { SpendTarget } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { Array, BigDecimal, Duration, Option } from "effect";

import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";

import { BudgetMeter } from "./budget-meter.tsx";
import { getViewableProjectCostsQuery } from "./project-costs-state.ts";
import { projectShare } from "./project-costs.ts";
import { spendDialogHandle } from "./spend-dialog.tsx";
import { SpendsTable } from "./spends-table.tsx";

const styles = stylex.create({
  root: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  header: {
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
  },
  title: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  figures: {
    margin: 0,
    gap: $spacing[8],
    display: "flex",
    flexWrap: "wrap",
  },
  figureLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  figureValue: {
    margin: 0,
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.medium,
  },
  overspent: {
    color: $color.destructive,
  },
  figureDetail: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  hint: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});

interface ProjectBudgetCardProps {
  readonly projectId: ProjectId;
}

/** Shows nothing to a Workspace Member who may not see rates and amounts. */
export function ProjectBudgetCard({ projectId }: ProjectBudgetCardProps) {
  const costs = useWorkspaceAtomSuspense(getViewableProjectCostsQuery);

  if (Option.isNone(costs)) {
    return null;
  }

  const { format } = makeMoneyFormat(costs.value.currency);
  const cost = costs.value.forProject(projectId);

  const projectSpends = costs.value.spends.filter(
    ({ allocation }) => !BigDecimal.isZero(projectShare(allocation, projectId))
  );

  return (
    <section {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.header)}>
        <h2 {...stylex.props(styles.title)}>Budget</h2>
        <Button
          variant="ghost"
          onClick={() => {
            spendDialogHandle.openWithPayload({
              kind: "create",
              target: SpendTarget.cases.Project.make({ projectId }),
            });
          }}
        >
          <Icons.Plus />
          Add spend
        </Button>
      </div>
      {cost.budget != null && (
        <BudgetMeter budget={cost.budget} spent={cost.spent} />
      )}
      <dl {...stylex.props(styles.figures)}>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Spent</dt>
          <dd {...stylex.props(styles.figureValue)}>{format(cost.spent)}</dd>
          {cost.budget != null && (
            <dd {...stylex.props(styles.figureDetail)}>
              of {format(cost.budget.amount)}
            </dd>
          )}
        </div>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Time</dt>
          <dd {...stylex.props(styles.figureValue)}>{format(cost.timeCost)}</dd>
        </div>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Spend</dt>
          <dd {...stylex.props(styles.figureValue)}>{format(cost.spend)}</dd>
          {!BigDecimal.isZero(cost.estimatedSpend) && (
            <dd {...stylex.props(styles.figureDetail)}>
              {format(cost.estimatedSpend)} estimated from hours
            </dd>
          )}
        </div>
        {cost.budget != null && cost.budget.health !== "overspent" && (
          <div>
            <dt {...stylex.props(styles.figureLabel)}>Remaining</dt>
            <dd {...stylex.props(styles.figureValue)}>
              {format(BigDecimal.subtract(cost.budget.amount, cost.spent))}
            </dd>
          </div>
        )}
        {cost.budget?.health === "overspent" && (
          <div>
            <dt {...stylex.props(styles.figureLabel)}>Over budget</dt>
            <dd {...stylex.props(styles.figureValue, styles.overspent)}>
              {format(BigDecimal.subtract(cost.spent, cost.budget.amount))}
            </dd>
          </div>
        )}
      </dl>
      {!Duration.isZero(cost.uncostedDuration) && (
        <p {...stylex.props(styles.hint)}>
          {formatDuration(cost.uncostedDuration)} of tracked time has no cost
          rate, so Time leaves it out.{" "}
          <Link from="/$workspaceSlug" to="/$workspaceSlug/settings/billing">
            Set cost rates
          </Link>
        </p>
      )}
      {Array.isReadonlyArrayNonEmpty(projectSpends) && (
        <SpendsTable
          costs={costs.value}
          spends={projectSpends}
          projectId={projectId}
        />
      )}
    </section>
  );
}
