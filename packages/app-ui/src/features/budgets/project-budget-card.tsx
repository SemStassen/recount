import { projectShare, SpendTarget } from "@recount/domain/spend";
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
import { getViewableProjectBurnsQuery } from "./project-burns-state.ts";
import { spendDialogHandle } from "./spend-dialog.tsx";
import { getViewableSpendsQuery } from "./spends-state.ts";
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
  const burns = useWorkspaceAtomSuspense(getViewableProjectBurnsQuery);
  const viewableSpends = useWorkspaceAtomSuspense(getViewableSpendsQuery);

  if (Option.isNone(burns) || Option.isNone(viewableSpends)) {
    return null;
  }

  const { format } = makeMoneyFormat(burns.value.currency);
  const burn = burns.value.forProject(projectId);

  const projectSpends = viewableSpends.value.spends.filter(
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
      {burn.budget != null && (
        <BudgetMeter
          budget={burn.budget}
          spent={burn.spent}
          isOverspent={burn.isOverspent}
        />
      )}
      <dl {...stylex.props(styles.figures)}>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Spent</dt>
          <dd {...stylex.props(styles.figureValue)}>{format(burn.spent)}</dd>
          {burn.budget != null && (
            <dd {...stylex.props(styles.figureDetail)}>
              of {format(burn.budget)}
            </dd>
          )}
        </div>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Time</dt>
          <dd {...stylex.props(styles.figureValue)}>
            {format(burn.timeAmount)}
          </dd>
        </div>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Spend</dt>
          <dd {...stylex.props(styles.figureValue)}>{format(burn.spend)}</dd>
          {!BigDecimal.isZero(burn.estimatedSpend) && (
            <dd {...stylex.props(styles.figureDetail)}>
              {format(burn.estimatedSpend)} estimated from hours
            </dd>
          )}
        </div>
        {burn.budget != null && !burn.isOverspent && (
          <div>
            <dt {...stylex.props(styles.figureLabel)}>Remaining</dt>
            <dd {...stylex.props(styles.figureValue)}>
              {format(BigDecimal.subtract(burn.budget, burn.spent))}
            </dd>
          </div>
        )}
        {burn.budget != null && burn.isOverspent && (
          <div>
            <dt {...stylex.props(styles.figureLabel)}>Over budget</dt>
            <dd {...stylex.props(styles.figureValue, styles.overspent)}>
              {format(BigDecimal.subtract(burn.spent, burn.budget))}
            </dd>
          </div>
        )}
      </dl>
      {!Duration.isZero(burn.unpricedDuration) && (
        <p {...stylex.props(styles.hint)}>
          {formatDuration(burn.unpricedDuration)} of tracked time has no hourly
          rate, so Time leaves it out.{" "}
          <Link from="/$workspaceSlug" to="/$workspaceSlug/settings/billing">
            Set a default rate
          </Link>
        </p>
      )}
      {Array.isReadonlyArrayNonEmpty(projectSpends) && (
        <SpendsTable
          currency={burns.value.currency}
          spends={projectSpends}
          projectId={projectId}
        />
      )}
    </section>
  );
}
