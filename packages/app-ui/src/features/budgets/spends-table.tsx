import { projectShare, SpendTarget } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { Badge } from "@recount/ui/badge";
import { MenuItem } from "@recount/ui/menu";
import { BigDecimal, DateTime } from "effect";
import type { Array } from "effect";

import type { SpendView } from "#atoms/budget.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";

import { deleteSpendDialogHandle } from "./delete-spend-dialog.tsx";
import type { ProjectCosts } from "./project-costs-state.ts";
import { spendDialogHandle } from "./spend-dialog.tsx";
import { formatSpendPeriod } from "./spend-period.ts";

interface SpendRow extends SpendView {
  /** The part this table counts: the Project's share, or the whole Spend. */
  readonly counted: BigDecimal.BigDecimal;
}

const columnHelper = createAppColumnHelper<SpendRow>();

interface SpendsTableProps {
  readonly costs: ProjectCosts;
  readonly spends: Array.NonEmptyReadonlyArray<SpendView>;
  /** Shows each Spend's share of this Project instead of its whole amount. */
  readonly projectId?: ProjectId;
}

export function SpendsTable({ costs, spends, projectId }: SpendsTableProps) {
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);
  const { format } = makeMoneyFormat(costs.currency);
  const zone = DateTime.zoneMakeLocal();

  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));

  const memberNames = new Map(
    members.map(({ id, username }) => [id, username])
  );

  const columns = columnHelper.columns([
    columnHelper.accessor(
      ({ period }) => DateTime.toEpochMillis(period.start),
      {
        id: "period",
        header: "Period",
        sortFn: "number",
        cell: ({ row }) => formatSpendPeriod(row.original.period, zone),
      }
    ),
    columnHelper.accessor(({ vendor }) => vendor, {
      id: "vendor",
      header: "Vendor",
      sortFn: "text",
    }),
    columnHelper.accessor(
      ({ target }) =>
        SpendTarget.match(target, {
          Project: ({ projectId: id }) => projectNames.get(id) ?? "",
          WorkspaceMember: ({ workspaceMemberId }) =>
            memberNames.get(workspaceMemberId) ?? "",
        }),
      { id: "paidFor", header: "Paid for", sortFn: "text" }
    ),
    columnHelper.accessor(({ counted }) => BigDecimal.toNumberUnsafe(counted), {
      id: "amount",
      header: projectId === undefined ? "Amount" : "Share",
      sortFn: "number",
      cell: ({ row }) => format(row.original.counted),
    }),
    columnHelper.display({
      id: "split",
      header: "Split",
      cell: ({ row }) => {
        const { allocation } = row.original;

        if (!BigDecimal.isZero(allocation.unassigned)) {
          return <Badge>Unassigned</Badge>;
        }

        if (allocation.shares.every((share) => !share.isEstimate)) {
          return "—";
        }

        return allocation.shares
          .map(
            (share) =>
              `${projectNames.get(share.projectId) ?? "Unknown project"} ${format(share.amount)}`
          )
          .join(", ");
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ cell, row }) => (
        <cell.MenuCell label={`Actions for ${row.original.vendor}`}>
          <MenuItem
            onClick={() => {
              spendDialogHandle.openWithPayload({
                kind: "edit",
                spend: row.original,
              });
            }}
          >
            Edit
          </MenuItem>
          <MenuItem
            onClick={() => {
              deleteSpendDialogHandle.openWithPayload(row.original.id);
            }}
          >
            Delete
          </MenuItem>
        </cell.MenuCell>
      ),
    }),
  ]);

  const table = useAppTable(
    {
      columns,
      data: spends.map((spend) => ({
        ...spend,
        counted:
          projectId === undefined
            ? spend.amount
            : projectShare(spend.allocation, projectId),
      })),
      getRowId: ({ id }) => id,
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
