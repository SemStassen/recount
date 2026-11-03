import { effectiveHourlyRate } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import { MenuItem } from "@recount/ui/menu";
import { textStyles } from "@recount/ui/mixins.stylex";
import { $radius, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { BigDecimal } from "effect";
import type { Array } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import type { ProjectView } from "#atoms/projects.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { deleteProjectDialogHandle } from "#features/project/delete-project-dialog.tsx";
import { useMoneyFormat } from "#hooks/use-money-format.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

const handleOpenDeleteProjectDialog = (id: ProjectView["id"]) => {
  deleteProjectDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<
  ProjectView & { hourlyRate: HourlyRateAmount | null }
>();

interface ProjectsTableProps {
  projects: Array.NonEmptyReadonlyArray<ProjectView>;
}

export function ProjectsTable({ projects }: ProjectsTableProps) {
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const moneyFormat = useMoneyFormat();

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Name",
      sortFn: "text",
      cell: ({ row }) => (
        <div {...stylex.props(styles.nameColumnCell)}>
          <div {...stylex.props(styles.colorSwatch(row.original.color))} />
          <div {...stylex.props(textStyles.lineClamp(1))}>
            {row.original.name}
          </div>
        </div>
      ),
    }),
    columnHelper.accessor("isBillable", {
      header: "Billable",
      sortFn: "boolean",
      cell: ({ row }) => (row.original.isBillable ? "Yes" : "No"),
    }),
    columnHelper.accessor(
      (project) =>
        project.hourlyRate === null
          ? undefined
          : BigDecimal.toNumberUnsafe(project.hourlyRate),
      {
        id: "hourlyRate",
        header: "Hourly rate",
        sortFn: "number",
        sortUndefined: "last",
        cell: ({ row }) =>
          row.original.hourlyRate === null
            ? "—"
            : moneyFormat.formatHourlyRate(row.original.hourlyRate),
      }
    ),
    columnHelper.accessor((project) => project.externalProject?.provider, {
      id: "integration",
      header: "Integrations",
      sortFn: "text",
      cell: ({ getValue }) => {
        const value = getValue();

        return value ?? "—";
      },
    }),
    columnHelper.display({
      id: "status",
      header: "Status",
      cell: ({ row }) =>
        row.original.archivedAt === null ? "Active" : "Archived",
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ cell, row }) => (
        <cell.MenuCell label={`Actions for ${row.original.name}`}>
          <MenuItem
            onClick={() => {
              handleOpenDeleteProjectDialog(row.original.id);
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
      data: projects.map((project) => ({
        ...project,
        hourlyRate: effectiveHourlyRate(billing.hourlyRates, {
          projectId: project.id,
          clientId: project.clientId,
        }),
      })),
      getRowId: (project) => project.id,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Content
        label="Projects"
        columns={`repeat(${columns.length - 1}, 1fr) auto`}
      >
        <table.Header />
        <table.Body>
          {() =>
            table.getRowModel().rows.map((row) => (
              <table.Row
                key={row.id}
                row={row}
                render={
                  <Link
                    from="/$workspaceSlug"
                    to="/$workspaceSlug/projects/$projectId"
                    params={{
                      projectId: row.original.id,
                    }}
                  />
                }
              />
            ))
          }
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}

const styles = stylex.create({
  nameColumnCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  colorSwatch: (color: string) => ({
    borderRadius: $radius.full,
    backgroundColor: color,
    flexShrink: 0,
    height: 24,
    width: 24,
  }),
});
