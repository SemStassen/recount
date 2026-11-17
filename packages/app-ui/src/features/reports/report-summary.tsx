import { projectBurnSpent } from "@recount/domain/budget";
import type { TimeEntry } from "@recount/domain/time-entry";
import type { HexColor } from "@recount/kernel";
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
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, BigDecimal, Duration, Option } from "effect";

import { getViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { ProjectBudgetMeter } from "#components/project-budget-meter.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";

import type { ReportCatalog } from "./report-catalog.ts";
import { groupTimeEntries } from "./report-groups.ts";
import type { ReportGroup, ReportGrouping } from "./report-groups.ts";

const columnHelper = createAppColumnHelper<ReportGroup>();

const groupingLabels = {
  project: "Project",
  client: "Client",
  activity: "Activity",
} satisfies Record<ReportGrouping, string>;

interface ReportSummaryProps {
  readonly timeEntries: ReadonlyArray<TimeEntry>;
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
  swatch: (color: HexColor) => ({
    borderRadius: $radius.full,
    backgroundColor: color,
    flexShrink: 0,
    height: 8,
    width: 8,
  }),
  shareTrack: {
    width: 80,
  },
});

export function ReportSummary({
  timeEntries,
  grouping,
  catalog,
}: ReportSummaryProps) {
  const moneyFormat = Option.map(catalog.currency, makeMoneyFormat);
  const projectBurns = useWorkspaceAtomSuspense(getViewableProjectBurnsQuery);

  const { groups, duration, billableDuration, billableAmount, timeEntryCount } =
    groupTimeEntries(timeEntries, grouping, catalog);

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: groupingLabels[grouping],
      sortFn: "text",
      cell: ({ cell, row }) => (
        <cell.ExpandableCell>
          {row.original.color != null && (
            <span
              aria-hidden="true"
              {...stylex.props(styles.swatch(row.original.color))}
            />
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
    ...Option.match(projectBurns, {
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
    }),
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

  if (Array.isReadonlyArrayEmpty(groups)) {
    return (
      <AppEmptyState
        title="No time in this period"
        description="Time entries that start in this period appear here."
      />
    );
  }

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
