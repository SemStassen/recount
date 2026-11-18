import { effectiveHourlyRate } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import {
  projectBudgetSpentRatio,
  projectBurnSpent,
} from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import type { ProjectId } from "@recount/kernel";
import { MenuItem } from "@recount/ui/menu";
import { textStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { BigDecimal, Option } from "effect";
import type { Array } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getViewableProjectBurnsQuery } from "#atoms/budget.ts";
import type { ProjectView } from "#atoms/projects.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { ColorDot } from "#components/color-dot.tsx";
import { ProjectBudgetMeter } from "#components/project-budget-meter.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";

import { useProjectArchive } from "./use-project-archive.ts";

const columnHelper = createAppColumnHelper<
  ProjectView & {
    hourlyRate: HourlyRateAmount | null;
    projectBurn: ProjectBurn | null;
  }
>();

interface ProjectsTableProps {
  projects: Array.NonEmptyReadonlyArray<ProjectView>;
  readonly onDeleteProject: (projectId: ProjectId) => void;
}

const styles = stylex.create({
  nameColumnCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

export function ProjectsTable({
  projects,
  onDeleteProject,
}: ProjectsTableProps) {
  const billing = useWorkspaceAtomSuspense(getViewableBillingQuery);
  const projectBurns = useWorkspaceAtomSuspense(getViewableProjectBurnsQuery);
  const projectArchive = useProjectArchive();

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Name",
      sortFn: "text",
      cell: ({ row }) => (
        <div {...stylex.props(styles.nameColumnCell)}>
          <ColorDot color={row.original.color} size="lg" />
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
    ...Option.match(billing, {
      onNone: () => [],
      onSome: ({ settings }) => {
        const moneyFormat = makeMoneyFormat(settings.currency);

        return [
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
          columnHelper.accessor(
            ({ projectBurn }): number | undefined => {
              if (projectBurn === null || projectBurn.budget === null) {
                return undefined;
              }

              return projectBudgetSpentRatio({
                budget: projectBurn.budget,
                spent: projectBurnSpent(projectBurn),
              });
            },
            {
              id: "budget",
              header: "Budget",
              sortFn: "number",
              sortUndefined: "last",
              cell: ({ row }) => {
                const { projectBurn } = row.original;

                if (projectBurn === null || projectBurn.budget === null) {
                  return "—";
                }

                return (
                  <ProjectBudgetMeter
                    budget={projectBurn.budget}
                    spent={projectBurnSpent(projectBurn)}
                    size="small"
                  />
                );
              },
            }
          ),
        ];
      },
    }),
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
              onDeleteProject(row.original.id);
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
        hourlyRate: Option.match(billing, {
          onNone: () => null,
          onSome: ({ hourlyRates }) =>
            effectiveHourlyRate(hourlyRates, {
              projectId: project.id,
              clientId: project.clientId,
            }),
        }),
        projectBurn: Option.match(projectBurns, {
          onNone: () => null,
          onSome: (projectBurnByProject) =>
            projectBurnByProject.get(project.id) ?? null,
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
        <table.Body
          rows={() => table.getRowModel().rows}
          groups={["Active", "Archived"]}
          groupBy={(project) =>
            project.archivedAt == null ? "Active" : "Archived"
          }
        >
          {(row) => (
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
          )}
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
