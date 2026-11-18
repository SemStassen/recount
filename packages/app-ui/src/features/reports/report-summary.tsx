import { projectBurnSpent } from "@recount/domain/budget";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@recount/ui/meter";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal, Duration, Option } from "effect";

import { getViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { ColorDot } from "#components/color-dot.tsx";
import { ProjectBudgetMeter } from "#components/project-budget-meter.tsx";
import {
  useWorkspaceAtomSuspense,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";

import type { ClassifiableTime, ReportCatalog } from "./report-catalog.ts";
import { groupReportTime } from "./report-groups.ts";
import type { ReportGroup, ReportGrouping } from "./report-groups.ts";
import { reportFilterAtom } from "./report-state.ts";

const columnHelper = createAppColumnHelper<ReportGroup>();

const groupingLabels = {
  project: "Project",
  client: "Client",
  activity: "Activity",
  workspaceMember: "Member",
} satisfies Record<ReportGrouping, string>;

interface ReportSummaryProps {
  readonly time: ReadonlyArray<ClassifiableTime>;
  readonly grouping: ReportGrouping;
  readonly catalog: ReportCatalog;
}

const styles = stylex.create({
  root: {
    gap: $spacing[6],
    paddingBlock: $spacing[6],
    display: "flex",
    flexDirection: "column",
  },
  figures: {
    margin: 0,
    gap: $spacing[8],
    display: "flex",
  },
  figureLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  figureValue: {
    margin: 0,
    fontSize: $fontSize.xl,
    fontWeight: $fontWeight.medium,
  },
  shareTrack: {
    width: 80,
  },
});

export function ReportSummary({ time, grouping, catalog }: ReportSummaryProps) {
  const moneyFormat = Option.map(catalog.currency, makeMoneyFormat);
  const projectBurns = useWorkspaceAtomSuspense(getViewableProjectBurnsQuery);
  const filter = useWorkspaceAtomValue(reportFilterAtom);

  const { groups, duration, billableDuration, billableAmount, timeEntryCount } =
    groupReportTime(time, grouping, catalog);

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: groupingLabels[grouping],
      sortFn: "text",
      cell: ({ cell, row }) => (
        <cell.ExpandableCell>
          {row.original.color != null && (
            <ColorDot color={row.original.color} size="sm" />
          )}
          {row.original.name}
        </cell.ExpandableCell>
      ),
    }),
    columnHelper.accessor((group) => Duration.toMillis(group.duration), {
      id: "duration",
      header: "Time",
      sortFn: "number",
      cell: ({ row }) => formatDuration(row.original.duration),
    }),
    columnHelper.accessor(
      (group) => Duration.toMillis(group.billableDuration),
      {
        id: "billable",
        header: "Billable",
        sortFn: "number",
        cell: ({ row }) =>
          Duration.isZero(row.original.billableDuration)
            ? "—"
            : formatDuration(row.original.billableDuration),
      }
    ),
    ...Option.match(moneyFormat, {
      onNone: () => [],
      onSome: ({ format }) => [
        columnHelper.accessor(
          (group) => BigDecimal.toNumberUnsafe(group.billableAmount),
          {
            id: "amount",
            header: "Amount",
            sortFn: "number",
            cell: ({ row }) =>
              BigDecimal.isZero(row.original.billableAmount)
                ? "—"
                : format(row.original.billableAmount),
          }
        ),
      ],
    }),
    columnHelper.accessor((group) => Duration.toMillis(group.duration), {
      id: "share",
      header: "Share",
      sortFn: "number",
      cell: ({ row }) =>
        row.original.share == null ? null : (
          <Meter value={row.original.share} max={1}>
            <MeterLabel xstyle={a11yStyles.visuallyHidden}>Share</MeterLabel>
            <MeterTrack xstyle={styles.shareTrack}>
              <MeterIndicator />
            </MeterTrack>
            <MeterValue />
          </Meter>
        ),
    }),
    // A Project's budget burns on everyone's time, so it would not add up against some Members' hours.
    ...Option.match(
      Option.filter(projectBurns, () => filter.workspaceMemberIds.length === 0),
      {
        onNone: () => [],
        onSome: (projectBurnByProject) => [
          columnHelper.display({
            id: "budget",
            header: "Project budget",
            cell: ({ row }) => {
              const { projectId } = row.original;

              const projectBurn =
                projectId === null
                  ? undefined
                  : projectBurnByProject.get(projectId);

              if (projectBurn === undefined || projectBurn.budget === null) {
                return null;
              }

              return (
                <ProjectBudgetMeter
                  budget={projectBurn.budget}
                  spent={projectBurnSpent(projectBurn)}
                  size="small"
                />
              );
            },
          }),
        ],
      }
    ),
  ]);

  const table = useAppTable(
    {
      columns,
      data: groups,
      getRowId: (group) => group.id,
      getSubRows: (group) => group.subGroups,
    },
    () => null
  );

  return (
    <div {...stylex.props(styles.root)}>
      <dl {...stylex.props(styles.figures)}>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Total</dt>
          <dd {...stylex.props(styles.figureValue)}>
            {formatDuration(duration)}
          </dd>
        </div>
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Billable</dt>
          <dd {...stylex.props(styles.figureValue)}>
            {formatDuration(billableDuration)}
          </dd>
        </div>
        {Option.isSome(moneyFormat) && (
          <div>
            <dt {...stylex.props(styles.figureLabel)}>Amount</dt>
            <dd {...stylex.props(styles.figureValue)}>
              {moneyFormat.value.format(billableAmount)}
            </dd>
          </div>
        )}
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Time entries</dt>
          <dd {...stylex.props(styles.figureValue)}>{timeEntryCount}</dd>
        </div>
      </dl>
      <table.AppTable>
        <table.Content
          label={`Time by ${groupingLabels[grouping].toLowerCase()}`}
          columns={`repeat(${columns.length}, minmax(max-content, 1fr))`}
        >
          <table.Header />
          <table.Body rows={() => table.getRowModel().rows}>
            {(row) => <table.Row key={row.id} row={row} />}
          </table.Body>
        </table.Content>
      </table.AppTable>
    </div>
  );
}
