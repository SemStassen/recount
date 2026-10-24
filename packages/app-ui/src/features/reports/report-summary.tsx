import type { HexColor } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  $color,
  $controlHeight,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Subscribe } from "@tanstack/react-table";
import { Array, Duration } from "effect";

import type { TimeEntryTotal } from "#atoms/time-tracking.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { formatDuration } from "#lib/utils/date-time-format.ts";

import type { ReportCatalog } from "./report-catalog.ts";
import { groupTotals } from "./report-groups.ts";
import type { ReportGroup } from "./report-groups.ts";
import type { ReportGrouping } from "./report-period.ts";

const columnHelper = createAppColumnHelper<ReportGroup>();

const groupingLabels = {
  project: "Project",
  client: "Client",
  activity: "Activity",
} satisfies Record<ReportGrouping, string>;

const columnsByGrouping = {
  project: groupColumns(groupingLabels.project),
  client: groupColumns(groupingLabels.client),
  activity: groupColumns(groupingLabels.activity),
} satisfies Record<ReportGrouping, ReturnType<typeof groupColumns>>;

function groupColumns(label: string) {
  return columnHelper.columns([
    columnHelper.accessor("name", {
      header: label,
      sortFn: "text",
      cell: ({ row, table }) => (
        <span {...stylex.props(styles.name(row.depth))}>
          {row.getCanExpand() ? (
            <Subscribe source={table.atoms.expanded}>
              {() => (
                <Button
                  aria-label={`${row.getIsExpanded() ? "Collapse" : "Expand"} ${row.original.name}`}
                  aria-expanded={row.getIsExpanded()}
                  size="icon-sm"
                  variant="ghost"
                  onClick={row.getToggleExpandedHandler()}
                >
                  {row.getIsExpanded() ? (
                    <Icons.ChevronDown />
                  ) : (
                    <Icons.ChevronRight />
                  )}
                </Button>
              )}
            </Subscribe>
          ) : (
            <span {...stylex.props(styles.expanderSpace)} />
          )}
          {row.original.color != null && (
            <span
              aria-hidden="true"
              {...stylex.props(styles.swatch(row.original.color))}
            />
          )}
          {row.original.name}
        </span>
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
    columnHelper.accessor((group) => Duration.toMillis(group.duration), {
      id: "share",
      header: "Share",
      sortFn: "number",
      cell: ({ row }) =>
        row.original.share === null ? null : (
          <span {...stylex.props(styles.share)}>
            <span {...stylex.props(styles.shareTrack)}>
              <span {...stylex.props(styles.shareBar(row.original.share))} />
            </span>
            {row.original.share.toLocaleString(undefined, {
              style: "percent",
              maximumFractionDigits: 0,
            })}
          </span>
        ),
    }),
  ]);
}

interface ReportSummaryProps {
  readonly totals: ReadonlyArray<TimeEntryTotal>;
  readonly grouping: ReportGrouping;
  readonly catalog: ReportCatalog;
}

export function ReportSummary({
  totals,
  grouping,
  catalog,
}: ReportSummaryProps) {
  const { groups, duration, billableDuration, timeEntryCount } = groupTotals(
    totals,
    grouping,
    catalog
  );

  const table = useAppTable(
    {
      columns: columnsByGrouping[grouping],
      data: groups,
      getRowId: (group) => group.id,
      getSubRows: (group) => group.subGroups,
    },
    () => null
  );

  if (!Array.isReadonlyArrayNonEmpty(groups)) {
    return (
      <AppEmptyState
        title="No time in this period"
        description="Completed time entries that start in this period appear here."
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
        <div>
          <dt {...stylex.props(styles.figureLabel)}>Time entries</dt>
          <dd {...stylex.props(styles.figureValue)}>{timeEntryCount}</dd>
        </div>
      </dl>
      <table.AppTable>
        <table.Content
          label={`Time by ${groupingLabels[grouping].toLowerCase()}`}
        >
          <table.Header />
          <table.Body>
            {() =>
              table
                .getRowModel()
                .rows.map((row) => <table.Row key={row.id} row={row} />)
            }
          </table.Body>
        </table.Content>
      </table.AppTable>
    </div>
  );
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
  name: (depth: number) => ({
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    paddingInlineStart: `calc(${depth} * ${$spacing[6]})`,
  }),
  expanderSpace: {
    flexShrink: 0,
    width: $controlHeight.sm,
  },
  swatch: (color: HexColor) => ({
    borderRadius: $radius.full,
    backgroundColor: color,
    flexShrink: 0,
    height: 8,
    width: 8,
  }),
  share: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  shareTrack: {
    borderRadius: $radius.full,
    overflow: "hidden",
    backgroundColor: $color.muted,
    height: 6,
    width: 80,
  },
  shareBar: (share: number) => ({
    backgroundColor: $color.primary,
    display: "block",
    height: "100%",
    width: `${share * 100}%`,
  }),
});
