import { effectiveHourlyRate } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import {
  ProjectBudgetRenewal,
  projectBudgetSpentRatio,
  projectBurnSpent,
} from "@recount/domain/budget";
import type {
  ProjectBudgetAmount,
  ProjectBurn,
  RetainerFirstDay,
  RetainerPeriod,
} from "@recount/domain/budget";
import type { ProjectView } from "@recount/protocol/rpc/project";
import { textStyles } from "@recount/ui/mixins.stylex";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { Array, BigDecimal, Data, Option } from "effect";

import { ActionMenu } from "#action/action-menu.tsx";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import {
  listViewableProjectBurnsQuery,
  listViewableRetainerPeriodsQuery,
} from "#atoms/budget.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { ColorDot } from "#components/color-dot.tsx";
import { formatMonth } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { projectActions } from "./project-actions.ts";
import { ProjectBudgetMeter } from "./project-budget-meter.tsx";

/** What the Budget column shows: all of a total's Project Burn, this month of a Retainer, or the month a Retainer starts. */
type BudgetColumnValue = Data.TaggedEnum<{
  Burning: {
    readonly budget: ProjectBudgetAmount;
    readonly spent: BigDecimal.BigDecimal;
    readonly isRetainerPeriod: boolean;
  };
  RetainerNotStarted: { readonly firstDay: RetainerFirstDay };
}>;

const BudgetColumnValue = Data.taggedEnum<BudgetColumnValue>();

interface ProjectRow extends ProjectView {
  hourlyRate: HourlyRateAmount | null;
  budgetColumnValue: BudgetColumnValue | null;
}

/** `retainerPeriods` are oldest first, so the last one is this month. It is empty for a Retainer that has not started. */
function budgetColumnValue(
  projectBurn: ProjectBurn | null,
  retainerPeriods: ReadonlyArray<RetainerPeriod>
): BudgetColumnValue | null {
  if (projectBurn?.budget == null) {
    return null;
  }

  const { amount, renewal } = projectBurn.budget;

  return ProjectBudgetRenewal.match(renewal, {
    Never: () =>
      BudgetColumnValue.Burning({
        budget: amount,
        spent: projectBurnSpent(projectBurn),
        isRetainerPeriod: false,
      }),
    Monthly: ({ firstDay }) =>
      Option.match(Array.last(retainerPeriods), {
        onNone: () => BudgetColumnValue.RetainerNotStarted({ firstDay }),
        onSome: (currentRetainerPeriod) =>
          BudgetColumnValue.Burning({
            budget: currentRetainerPeriod.amount,
            spent: projectBurnSpent(currentRetainerPeriod),
            isRetainerPeriod: true,
          }),
      }),
  });
}

const columnHelper = createAppColumnHelper<ProjectRow>();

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
  const billing = useWorkspaceQuerySuspense(getViewableBillingQuery);
  const projectBurns = useWorkspaceQuerySuspense(listViewableProjectBurnsQuery);

  const retainerPeriods = useWorkspaceQuerySuspense(
    listViewableRetainerPeriodsQuery
  );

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
            ({ budgetColumnValue: value }): number | undefined => {
              if (value !== null && BudgetColumnValue.$is("Burning")(value)) {
                return projectBudgetSpentRatio(value);
              }

              return undefined;
            },
            {
              id: "budget",
              header: "Budget",
              sortFn: "number",
              sortUndefined: "last",
              cell: ({ row }) => {
                const value = row.original.budgetColumnValue;

                if (value === null) {
                  return "—";
                }

                return BudgetColumnValue.$match(value, {
                  RetainerNotStarted: ({ firstDay }) => (
                    <span {...stylex.props(styles.budgetNote)}>
                      Starts {formatMonth(firstDay)}
                    </span>
                  ),
                  Burning: ({ budget, spent, isRetainerPeriod }) => (
                    <div {...stylex.props(styles.budgetColumnCell)}>
                      <ProjectBudgetMeter
                        budget={budget}
                        spent={spent}
                        size="small"
                      />
                      {isRetainerPeriod && (
                        <span {...stylex.props(styles.budgetNote)}>
                          / month
                        </span>
                      )}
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
            effectiveHourlyRate(hourlyRates, {
              projectId: project.id,
              clientId: project.clientId,
            }),
        }),
        budgetColumnValue: budgetColumnValue(
          Option.match(projectBurns, {
            onNone: () => null,
            onSome: (projectBurnByProject) =>
              projectBurnByProject.get(project.id) ?? null,
          }),
          Option.match(retainerPeriods, {
            onNone: () => [],
            onSome: (retainerPeriodsByProject) =>
              retainerPeriodsByProject[project.id] ?? [],
          })
        ),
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
