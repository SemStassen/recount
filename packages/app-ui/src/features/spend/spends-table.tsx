import {
  findSpendShare,
  isUnassignedSpend,
  SpendTarget,
} from "@recount/domain/spend";
import type { SpendAllocation } from "@recount/domain/spend";
import type { ProjectId, WorkspaceId } from "@recount/kernel";
import { Badge } from "@recount/ui/badge";
import { MenuItem } from "@recount/ui/menu";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal, Option } from "effect";
import type { Array } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { getViewableSpendsQuery } from "#atoms/spend.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { ColorDot } from "#components/color-dot.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { formatDayRange } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";

import { deleteSpendDialogHandle } from "./delete-spend-dialog.tsx";
import { spendDialogHandle } from "./spend-dialog.tsx";

const columnHelper = createAppColumnHelper<SpendAllocation>();

const styles = stylex.create({
  cell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

/** The queries behind a Spends table, for the routes that show one to preload. */
export function spendsTableQueries(workspaceId: WorkspaceId) {
  return [
    getViewableSpendsQuery(workspaceId),
    listWorkspaceMembersQuery(workspaceId),
    getViewableBillingQuery(workspaceId),
  ] as const;
}

interface SpendsTableProps {
  readonly spends: Array.NonEmptyReadonlyArray<SpendAllocation>;
  /** Shows each Spend's share of this Project instead of its whole amount. */
  readonly projectId?: ProjectId;
}

export function SpendsTable({ spends, projectId }: SpendsTableProps) {
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const workspaceMembers = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);

  const projectsById = new Map(
    projects.map((project) => [project.id, project])
  );

  const workspaceMembersById = new Map(
    workspaceMembers.map((workspaceMember) => [
      workspaceMember.id,
      workspaceMember,
    ])
  );

  const columns = columnHelper.columns([
    columnHelper.accessor(({ spend }) => spend.vendor, {
      id: "vendor",
      header: "Vendor",
      sortFn: "text",
      getGroupingValue: ({ spend }) => spend.vendor.toLowerCase(),
      cell: ({ cell, getValue }) => (
        <cell.ExpandableCell>{getValue()}</cell.ExpandableCell>
      ),
    }),
    columnHelper.accessor(({ spend }) => spend.period.firstDay, {
      id: "period",
      header: "Period",
      sortFn: "text",
      cell: ({ row }) =>
        row.getIsGrouped() ? null : formatDayRange(row.original.spend.period),
    }),
    columnHelper.accessor(
      ({ spend }) =>
        SpendTarget.match(spend.target, {
          Project: ({ projectId: id }) => projectsById.get(id)?.name ?? "",
          WorkspaceMember: ({ workspaceMemberId }) =>
            workspaceMembersById.get(workspaceMemberId)?.username ?? "",
        }),
      {
        id: "paidFor",
        header: "Paid for",
        sortFn: "text",
        cell: ({ row, getValue }) => {
          if (row.getIsGrouped()) {
            return null;
          }

          return (
            <span {...stylex.props(styles.cell)}>
              {SpendTarget.match(row.original.spend.target, {
                Project: ({ projectId: id }) => (
                  <ColorDot color={projectsById.get(id)?.color ?? null} />
                ),
                WorkspaceMember: ({ workspaceMemberId }) => (
                  <AppAvatar
                    imageUrl={
                      workspaceMembersById.get(workspaceMemberId)?.avatarUrl ??
                      null
                    }
                    name={getValue()}
                  />
                ),
              })}
              {getValue()}
            </span>
          );
        },
      }
    ),
    columnHelper.accessor(
      (allocation) =>
        projectId === undefined
          ? allocation.spend.amount
          : Option.match(findSpendShare(allocation, projectId), {
              onNone: () => BigDecimal.fromBigInt(0n),
              onSome: ({ amount }) => amount,
            }),
      {
        id: "amount",
        header: "Amount",
        // Amount ranks the vendors by their total. Inside a vendor the data order, newest first, holds.
        sortFn: (rowA, rowB, columnId) => {
          if (!rowA.getIsGrouped()) {
            return 0;
          }

          return BigDecimal.Order(
            rowA.getValue(columnId),
            rowB.getValue(columnId)
          );
        },
        aggregationFn: {
          aggregate: ({ rows, getValue }) =>
            BigDecimal.sumAll(rows.map(getValue)),
        },
        aggregatedCell: ({ row, getValue }) => (
          <SpendAmount
            amount={getValue()}
            includesUnassigned={row
              .getLeafRows()
              .some(({ original }) => isUnassignedSpend(original))}
          />
        ),
        cell: ({ row, getValue }) => (
          <SpendAmount
            amount={getValue()}
            includesUnassigned={isUnassignedSpend(row.original)}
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
      data: spends.toSorted((a, b) =>
        b.spend.period.firstDay.localeCompare(a.spend.period.firstDay)
      ),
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
    <span {...stylex.props(styles.cell)}>
      {format(amount)}
      {includesUnassigned && <Badge>Unassigned</Badge>}
    </span>
  );
}
