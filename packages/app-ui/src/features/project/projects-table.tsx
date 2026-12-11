import { useAtomValue } from "@effect/atom-react";
import { effectiveHourlyRateAt } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import {
  ProjectBudgetBurn,
  projectBudgetSpentRatio,
  burnTotalsSpent,
} from "@recount/domain/budget";
import type { ProjectBurn } from "@recount/domain/budget";
import * as CalendarDate from "@recount/kernel/calendar-date";
import type { ProjectView } from "@recount/protocol/rpc/project";
import { textStyles } from "@recount/ui/mixins.stylex";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { BigDecimal, Option } from "effect";
import type { Array } from "effect";

import { ActionMenu } from "#action/action-menu.tsx";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { ColorDot } from "#components/color-dot.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { formatLongMonthYear } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { projectActions } from "./project-actions.ts";
import { ProjectBudgetMeter } from "./project-budget-meter.tsx";

const columnHelper = createAppColumnHelper<
  ProjectView & {
    hourlyRate: HourlyRateAmount | null;
    projectBurn: ProjectBurn | null;
  }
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
  budgetColumnCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  budgetNote: {
    color: $color.mutedForeground,
    whiteSpace: "nowrap",
  },
});

export function ProjectsTable({ projects }: ProjectsTableProps) {
  const { timeZone } = useWorkspace();
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const today = CalendarDate.inZone(nowUtc, timeZone);
  const billing = useWorkspaceQuerySuspense(getViewableBillingQuery);
  const projectBurns = useWorkspaceQuerySuspense(listViewableProjectBurnsQuery);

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
              if (projectBurn?.budget == null) {
                return undefined;
              }

              const ratio = ProjectBudgetBurn.match(projectBurn.budget, {
                UpcomingRetainer: () => null,
                Fixed: ({ amount }) =>
                  projectBudgetSpentRatio({
                    budget: amount,
                    spent: burnTotalsSpent(projectBurn.total),
                  }),
                ActiveRetainer: ({ amount, currentPeriod }) =>
                  projectBudgetSpentRatio({
                    budget: amount,
                    spent: burnTotalsSpent(currentPeriod.total),
                  }),
              });

              return ratio ?? undefined;
            },
            {
              id: "budget",
              header: "Budget",
              sortFn: "number",
              sortUndefined: "last",
              cell: ({ row }) => {
                const { projectBurn } = row.original;

                if (projectBurn?.budget == null) {
                  return "—";
                }

                return ProjectBudgetBurn.match(projectBurn.budget, {
                  UpcomingRetainer: ({ startMonth }) => (
                    <span {...stylex.props(styles.budgetNote)}>
                      Starts {formatLongMonthYear(startMonth)}
                    </span>
                  ),
                  Fixed: ({ amount }) => (
                    <ProjectBudgetMeter
                      budget={amount}
                      spent={burnTotalsSpent(projectBurn.total)}
                      size="small"
                    />
                  ),
                  ActiveRetainer: ({ amount, currentPeriod }) => (
                    <div {...stylex.props(styles.budgetColumnCell)}>
                      <ProjectBudgetMeter
                        budget={amount}
                        spent={burnTotalsSpent(currentPeriod.total)}
                        size="small"
                      />
                      <span {...stylex.props(styles.budgetNote)}>/ month</span>
                    </div>
                  ),
                });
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
      cell: ({ row }) => (
        <ActionMenu
          label={`Actions for ${row.original.name}`}
          actions={projectActions}
          subject={row.original}
        />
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
            effectiveHourlyRateAt(
              hourlyRates,
              {
                projectId: project.id,
                clientId: project.clientId,
              },
              today
            ),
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
