import { projectShare, SpendTarget } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  $breakpoint,
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { Array, BigDecimal, Duration, Option } from "effect";

import { spendDialogHandle } from "#features/spend/spend-dialog.tsx";
import { getViewableSpendsQuery } from "#features/spend/spends-state.ts";
import { SpendsTable } from "#features/spend/spends-table.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";

import { BudgetMeter } from "./budget-meter.tsx";
import { getViewableProjectBurnsQuery } from "./project-burns-state.ts";

const styles = stylex.create({
  root: {
    gap: $spacing[8],
    display: "flex",
    flexDirection: "column",
  },
  section: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  header: {
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $spacing[8],
  },
  title: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  figures: {
    margin: 0,
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    display: "grid",
    gridAutoColumns: "minmax(0, 1fr)",
    gridAutoFlow: { default: "column", [$breakpoint.mobile]: "row" },
  },
  figure: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderInlineStartStyle: { default: "solid", ":first-child": "none" },
    borderInlineStartWidth: { default: 1, [$breakpoint.mobile]: 0 },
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

interface ProjectBudgetSectionProps {
  readonly projectId: ProjectId;
}

/** Shows nothing to a Workspace Member who may not see rates and amounts. */
export function ProjectBudgetSection({ projectId }: ProjectBudgetSectionProps) {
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
    <div {...stylex.props(styles.root)}>
      <section {...stylex.props(styles.section)}>
        <h2 {...stylex.props(styles.title)}>Budget</h2>
        {burn.budget == null ? (
          <p {...stylex.props(styles.hint)}>This project has no budget.</p>
        ) : (
          <BudgetMeter
            budget={burn.budget}
            spent={burn.spent}
            isOverspent={burn.isOverspent}
          />
        )}
        <dl {...stylex.props(styles.figures)}>
          <div {...stylex.props(styles.figure)}>
            <dt {...stylex.props(styles.figureLabel)}>Spent</dt>
            <dd {...stylex.props(styles.figureValue)}>{format(burn.spent)}</dd>
            {burn.budget != null && (
              <dd {...stylex.props(styles.figureDetail)}>
                of {format(burn.budget)}
              </dd>
            )}
          </div>
          <div {...stylex.props(styles.figure)}>
            <dt {...stylex.props(styles.figureLabel)}>Time</dt>
            <dd {...stylex.props(styles.figureValue)}>
              {format(burn.timeAmount)}
            </dd>
          </div>
          <div {...stylex.props(styles.figure)}>
            <dt {...stylex.props(styles.figureLabel)}>Spend</dt>
            <dd {...stylex.props(styles.figureValue)}>{format(burn.spend)}</dd>
            {!BigDecimal.isZero(burn.estimatedSpend) && (
              <dd {...stylex.props(styles.figureDetail)}>
                {format(burn.estimatedSpend)} estimated from hours
              </dd>
            )}
          </div>
          {burn.budget != null && !burn.isOverspent && (
            <div {...stylex.props(styles.figure)}>
              <dt {...stylex.props(styles.figureLabel)}>Remaining</dt>
              <dd {...stylex.props(styles.figureValue)}>
                {format(BigDecimal.subtract(burn.budget, burn.spent))}
              </dd>
            </div>
          )}
          {burn.budget != null && burn.isOverspent && (
            <div {...stylex.props(styles.figure)}>
              <dt {...stylex.props(styles.figureLabel)}>Over budget</dt>
              <dd {...stylex.props(styles.figureValue, styles.overspent)}>
                {format(BigDecimal.subtract(burn.spent, burn.budget))}
              </dd>
            </div>
          )}
        </dl>
        {!Duration.isZero(burn.unpricedDuration) && (
          <p {...stylex.props(styles.hint)}>
            {formatDuration(burn.unpricedDuration)} of tracked time has no
            hourly rate, so Time leaves it out.{" "}
            <Link from="/$workspaceSlug" to="/$workspaceSlug/settings/billing">
              Set a default rate
            </Link>
          </p>
        )}
      </section>
      <section {...stylex.props(styles.section)}>
        <div {...stylex.props(styles.header)}>
          <h2 {...stylex.props(styles.title)}>Spend</h2>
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
        {Array.isReadonlyArrayNonEmpty(projectSpends) ? (
          <SpendsTable
            currency={burns.value.currency}
            spends={projectSpends}
            projectId={projectId}
          />
        ) : (
          <p {...stylex.props(styles.hint)}>
            No spend counts toward this project yet.
          </p>
        )}
      </section>
    </div>
  );
}
