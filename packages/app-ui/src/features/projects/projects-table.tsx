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
import { useMoneyFormat } from "#hooks/use-money-format.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { deleteProjectDialogHandle } from "./delete-project-dialog.tsx";
import { useProjectArchive } from "./use-project-archive.ts";

const handleOpenDeleteProjectDialog = (id: ProjectView["id"]) => {
  deleteProjectDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<
  ProjectView & { hourlyRate: HourlyRateAmount | null }
>();

interface ProjectsTableProps {
  projects: Array.NonEmptyReadonlyArray<ProjectView>;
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

export function ProjectsTable({ projects }: ProjectsTableProps) {
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const moneyFormat = useMoneyFormat();
  const projectArchive = useProjectArchive();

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
      id: "source",
      header: "Source",
      sortFn: "text",
      cell: ({ getValue }) => {
        const value = getValue();

        return value ?? "—";
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ cell, row }) => (
        <cell.MenuCell label={`Actions for ${row.original.name}`}>
          {row.original.archivedAt == null ? (
            <MenuItem
              disabled={projectArchive.isPending}
              onClick={() => {
                void projectArchive.archive(row.original.id);
              }}
            >
              Archive
            </MenuItem>
          ) : (
            <MenuItem
              disabled={projectArchive.isPending}
              onClick={() => {
                void projectArchive.unarchive(row.original.id);
              }}
            >
              Unarchive
            </MenuItem>
          )}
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

  const renderRow = (
    row: ReturnType<typeof table.getRowModel>["rows"][number]
  ) => (
    <table.Row
      key={row.id}
      row={row}
      render={
        <Link
          from="/$workspaceSlug"
          to="/$workspaceSlug/projects/$projectId"
          params={{ projectId: row.original.id }}
        />
      }
    />
  );

  return (
    <table.AppTable>
      <table.Content
        label="Projects"
        columns={`repeat(${columns.length - 1}, 1fr) auto`}
      >
        <table.Header />
        {projects.some((project) => project.archivedAt != null) ? (
          <>
            <table.Group label="Active">
              {() =>
                table
                  .getRowModel()
                  .rows.filter((row) => row.original.archivedAt == null)
                  .map(renderRow)
              }
            </table.Group>
            <table.Group label="Archived">
              {() =>
                table
                  .getRowModel()
                  .rows.filter((row) => row.original.archivedAt != null)
                  .map(renderRow)
              }
            </table.Group>
          </>
        ) : (
          <table.Body>
            {() => table.getRowModel().rows.map(renderRow)}
          </table.Body>
        )}
      </table.Content>
    </table.AppTable>
  );
}
