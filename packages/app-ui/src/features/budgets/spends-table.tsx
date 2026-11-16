import type { CurrencyCode } from "@recount/domain/billing";
import { projectShare, SpendTarget } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { Badge } from "@recount/ui/badge";
import { MenuItem } from "@recount/ui/menu";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, BigDecimal, DateTime, Order } from "effect";

import type { SpendView } from "#atoms/budget.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";

import { deleteSpendDialogHandle } from "./delete-spend-dialog.tsx";
import { spendDialogHandle } from "./spend-dialog.tsx";
import { formatSpendPeriod } from "./spend-period.ts";

interface SpendAmounts {
  /** The part this table counts: the Project's share, or the whole Spend. */
  readonly counted: BigDecimal.BigDecimal;
  readonly amount: BigDecimal.BigDecimal;
  readonly isPartlyUnassigned: boolean;
}

interface VendorRow extends SpendAmounts {
  readonly kind: "vendor";
  readonly id: string;
  readonly vendor: string;
  readonly subRows: ReadonlyArray<SpendRow>;
}

interface SpendRow extends SpendAmounts {
  readonly kind: "spend";
  readonly id: string;
  readonly spend: SpendView;
  readonly subRows: ReadonlyArray<never>;
}

type SpendTableRow = VendorRow | SpendRow;

const styles = stylex.create({
  amount: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  muted: {
    color: $color.mutedForeground,
  },
});

interface SpendAmountProps {
  readonly row: SpendAmounts;
  readonly currency: CurrencyCode;
}

function SpendAmount({ row, currency }: SpendAmountProps) {
  const { format } = makeMoneyFormat(currency);
  const isPart = !BigDecimal.equals(row.counted, row.amount);

  return (
    <span {...stylex.props(styles.amount)}>
      {format(row.counted)}
      {isPart && (
        <span {...stylex.props(styles.muted)}>of {format(row.amount)}</span>
      )}
      {row.isPartlyUnassigned && <Badge>Unassigned</Badge>}
    </span>
  );
}

const byCountedDescending = Order.mapInput(
  Order.flip(BigDecimal.Order),
  (row: SpendTableRow) => row.counted
);

const byPeriodDescending = Order.mapInput(
  Order.flip(DateTime.Order),
  (row: SpendRow) => row.spend.period.start
);

function groupByVendor(
  spends: ReadonlyArray<SpendView>,
  projectId: ProjectId | undefined
): ReadonlyArray<VendorRow> {
  const spendRows = spends.map((spend): SpendRow => ({
    kind: "spend",
    id: spend.id,
    spend,
    counted:
      projectId === undefined
        ? spend.amount
        : projectShare(spend.allocation, projectId),
    amount: spend.amount,
    isPartlyUnassigned: !BigDecimal.isZero(spend.allocation.unassigned),
    subRows: [],
  }));

  const byVendor = Array.groupBy(spendRows, (row) =>
    row.spend.vendor.trim().toLowerCase()
  );

  const vendorRows = Object.entries(byVendor).map(
    ([key, [first, ...rest]]): VendorRow => {
      const rows = [first, ...rest];

      return {
        kind: "vendor",
        id: `vendor:${key}`,
        vendor: first.spend.vendor,
        counted: BigDecimal.sumAll(rows.map((row) => row.counted)),
        amount: BigDecimal.sumAll(rows.map((row) => row.amount)),
        isPartlyUnassigned: rows.some((row) => row.isPartlyUnassigned),
        subRows: Array.sort(rows, byPeriodDescending),
      };
    }
  );

  return Array.sort(vendorRows, byCountedDescending);
}

const columnHelper = createAppColumnHelper<SpendTableRow>();

interface SpendsTableProps {
  readonly currency: CurrencyCode;
  readonly spends: Array.NonEmptyReadonlyArray<SpendView>;
  /** Shows each Spend's share of this Project instead of its whole amount. */
  readonly projectId?: ProjectId;
}

export function SpendsTable({ currency, spends, projectId }: SpendsTableProps) {
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);
  const zone = DateTime.zoneMakeLocal();

  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));

  const memberNames = new Map(
    members.map(({ id, username }) => [id, username])
  );

  const paidFor = ({ target }: SpendView) =>
    SpendTarget.match(target, {
      Project: ({ projectId: id }) => projectNames.get(id) ?? "",
      WorkspaceMember: ({ workspaceMemberId }) =>
        memberNames.get(workspaceMemberId) ?? "",
    });

  const columns = columnHelper.columns([
    columnHelper.accessor(
      (row) =>
        row.kind === "vendor"
          ? row.vendor
          : formatSpendPeriod(row.spend.period, zone),
      {
        id: "vendor",
        header: "Vendor",
        sortFn: "text",
        cell: ({ cell, row }) => {
          const { original } = row;

          return (
            <cell.ExpandableCell>
              {original.kind === "vendor" ? (
                <>
                  {original.vendor}
                  <span {...stylex.props(styles.muted)}>
                    {original.subRows.length}
                  </span>
                </>
              ) : (
                formatSpendPeriod(original.spend.period, zone)
              )}
            </cell.ExpandableCell>
          );
        },
      }
    ),
    columnHelper.accessor(
      (row) => (row.kind === "vendor" ? undefined : paidFor(row.spend)),
      {
        id: "paidFor",
        header: "Paid for",
        sortFn: "text",
        sortUndefined: "last",
      }
    ),
    columnHelper.accessor(({ counted }) => BigDecimal.toNumberUnsafe(counted), {
      id: "amount",
      header: "Amount",
      sortFn: "number",
      cell: ({ row }) => <SpendAmount row={row.original} currency={currency} />,
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ cell, row }) => {
        const { original } = row;

        if (original.kind === "vendor") {
          return null;
        }

        return (
          <cell.MenuCell label={`Actions for ${original.spend.vendor}`}>
            <MenuItem
              onClick={() => {
                spendDialogHandle.openWithPayload({
                  kind: "edit",
                  spend: original.spend,
                });
              }}
            >
              Edit
            </MenuItem>
            <MenuItem
              onClick={() => {
                deleteSpendDialogHandle.openWithPayload(original.spend.id);
              }}
            >
              Delete
            </MenuItem>
          </cell.MenuCell>
        );
      },
    }),
  ]);

  const table = useAppTable(
    {
      columns,
      data: groupByVendor(spends, projectId),
      getRowId: ({ id }) => id,
      getSubRows: (row) => row.subRows,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Content
        label="Spend"
        columns={`repeat(${columns.length - 1}, minmax(max-content, 1fr)) auto`}
      >
        <table.Header />
        <table.Body rows={() => table.getRowModel().rows}>
          {(row) => <table.Row key={row.id} row={row} />}
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
