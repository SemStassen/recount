import { SpendTarget } from "@recount/domain/spend";
import type { SpendAllocation } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { Badge } from "@recount/ui/badge";
import { MenuItem } from "@recount/ui/menu";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal, Option } from "effect";
import type { Array } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";

import { deleteSpendDialogHandle } from "./delete-spend-dialog.tsx";
import { spendDialogHandle } from "./spend-dialog.tsx";
import { formatSpendPeriod } from "./spend-period.ts";

const columnHelper = createAppColumnHelper<SpendAllocation>();

const styles = stylex.create({
  count: {
    color: $color.mutedForeground,
  },
  amount: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

interface SpendsTableProps {
  readonly spends: Array.NonEmptyReadonlyArray<SpendAllocation>;
  /** Shows each Spend's share of this Project instead of its whole amount. */
  readonly projectId?: ProjectId;
}

export function SpendsTable({ spends, projectId }: SpendsTableProps) {
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);

  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));

  const memberNames = new Map(
    members.map(({ id, username }) => [id, username])
  );

  const columns = columnHelper.columns([
    columnHelper.accessor(({ spend }) => spend.vendor, {
      id: "vendor",
      header: "Vendor",
      sortFn: "text",
      getGroupingValue: ({ spend }) => spend.vendor.toLowerCase(),
      cell: ({ cell, row, getValue }) => (
        <cell.ExpandableCell>
          {getValue()}
          <span {...stylex.props(styles.count)}>{row.subRows.length}</span>
        </cell.ExpandableCell>
      ),
    }),
    columnHelper.accessor(({ spend }) => spend.period.firstDay, {
      id: "period",
      header: "Period",
      sortFn: "text",
      cell: ({ row }) =>
        row.getIsGrouped()
          ? null
          : formatSpendPeriod(row.original.spend.period),
    }),
    columnHelper.accessor(
      ({ spend }) =>
        SpendTarget.match(spend.target, {
          Project: ({ projectId: id }) => projectNames.get(id) ?? "",
          WorkspaceMember: ({ workspaceMemberId }) =>
            memberNames.get(workspaceMemberId) ?? "",
        }),
      { id: "paidFor", header: "Paid for", sortFn: "text" }
    ),
    columnHelper.accessor(
      (allocation) =>
        projectId === undefined
          ? allocation.spend.amount
          : spendShareForProject(allocation, projectId),
      {
        id: "amount",
        header: "Amount",
        sortFn: (rowA, rowB, columnId) =>
          BigDecimal.Order(rowA.getValue(columnId), rowB.getValue(columnId)),
        aggregationFn: {
          aggregate: ({ rows, getValue }) =>
            BigDecimal.sumAll(rows.map(getValue)),
        },
        aggregatedCell: ({ row, getValue }) => (
          <SpendAmount
            amount={getValue()}
            includesUnassigned={row
              .getLeafRows()
              .some(({ original }) => isUnassigned(original))}
          />
        ),
        cell: ({ row, getValue }) => (
          <SpendAmount
            amount={getValue()}
            includesUnassigned={isUnassigned(row.original)}
          />
        ),
      }
    ),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ cell, row }) => {
        if (row.getIsGrouped()) {
          return null;
        }

        const { spend } = row.original;

        return (
          <cell.MenuCell label={`Actions for ${spend.vendor}`}>
            <MenuItem
              onClick={() => {
                spendDialogHandle.openWithPayload({ kind: "edit", spend });
              }}
            >
              Edit
            </MenuItem>
            <MenuItem
              onClick={() => {
                deleteSpendDialogHandle.openWithPayload(spend.id);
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
      data: spends,
      getRowId: ({ spend }) => spend.id,
      initialState: {
        grouping: ["vendor"],
        sorting: [{ id: "amount", desc: true }],
      },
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

function spendShareForProject(
  { shares }: SpendAllocation,
  projectId: ProjectId
) {
  return BigDecimal.sumAll(
    shares.flatMap((share) =>
      share.projectId === projectId ? [share.amount] : []
    )
  );
}

interface SpendAmountProps {
  readonly amount: BigDecimal.BigDecimal;
  readonly includesUnassigned: boolean;
}

function SpendAmount({ amount, includesUnassigned }: SpendAmountProps) {
  const billing = useWorkspaceAtomSuspense(getViewableBillingQuery);

  if (Option.isNone(billing)) {
    return null;
  }

  const { format } = makeMoneyFormat(billing.value.settings.currency);

  return (
    <span {...stylex.props(styles.amount)}>
      {format(amount)}
      {includesUnassigned && <Badge>Unassigned</Badge>}
    </span>
  );
}

function isUnassigned({ shares }: SpendAllocation) {
  return shares.length === 0;
}
