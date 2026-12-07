import {
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import {
  ProjectBudgetRenewal,
  RetainerFirstDay,
  SetProjectBudgetCommand,
} from "@recount/domain/budget";
import { UpdateProjectCommand } from "@recount/domain/project";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Effect, Equal, Option, Schema } from "effect";

import { RecordActions } from "#action/record-actions.tsx";
import { getManageableBillingQuery } from "#atoms/billing.ts";
import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { getProjectQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageBody,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageToolbar,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { HourlyRateInput, ProjectBudgetInput } from "#lib/amount-input.ts";
import { currentMonth } from "#lib/date-time-format.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";
import { changedValues } from "#utils/changed-values.ts";

import { projectActions } from "./project-actions.ts";
import { ProjectBudgetSection } from "./project-budget-section.tsx";
import {
  ProjectPropertiesCard,
  ProjectPropertiesPanel,
  ProjectPropertiesPanelToggle,
} from "./project-properties-panel.tsx";
import { ProjectRetainerHistory } from "./project-retainer-history.tsx";
import { ProjectSpendSection } from "./project-spend-section.tsx";
import { UpdateProjectForm } from "./update-project-form-schema.ts";
import type {
  BudgetRenewal,
  UpdateProjectFormValues,
} from "./update-project-form-schema.ts";

const projectRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/$projectId/"
);

const styles = stylex.create({
  content: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  projectHeading: {
    gap: $spacing[2],
    display: "flex",
  },
  nameField: {
    flex: "1",
    minWidth: 0,
  },
});

function projectBudgetRenewal(
  budgetRenewal: BudgetRenewal,
  budgetRetainerFirstDay: RetainerFirstDay
): ProjectBudgetRenewal {
  if (budgetRenewal === "monthly") {
    return ProjectBudgetRenewal.cases.Monthly.make({
      retainerFirstDay: budgetRetainerFirstDay,
    });
  }

  return ProjectBudgetRenewal.cases.Never.make({});
}

export function ProjectDetailPage() {
  const { projectId } = projectRoute.useParams();

  const project = useWorkspaceQuerySuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const manageableBilling = useWorkspaceQuerySuspense(
    getManageableBillingQuery
  );

  const rateTarget = HourlyRateTarget.cases.Project.make({
    projectId: project.id,
  });

  const projectHourlyRate = Option.match(manageableBilling, {
    onNone: () => null,
    onSome: ({ hourlyRates }) => ownHourlyRate(hourlyRates, rateTarget),
  });

  const viewableProjectBurns = useWorkspaceQuerySuspense(
    listViewableProjectBurnsQuery
  );

  const projectBudget = Option.match(viewableProjectBurns, {
    onNone: () => null,
    onSome: (projectBurnByProject) =>
      projectBurnByProject.get(project.id)?.budget ?? null,
  });

  const { timeZone } = useWorkspace();

  const savedRetainerFirstDay =
    projectBudget === null
      ? null
      : ProjectBudgetRenewal.match(projectBudget.renewal, {
          Never: () => null,
          Monthly: ({ retainerFirstDay }) => retainerFirstDay,
        });

  const savedProjectBudget =
    projectBudget === null
      ? null
      : { amount: projectBudget.amount, renewal: projectBudget.renewal };

  const defaultValues: UpdateProjectFormValues = {
    clientId: project.clientId,
    name: project.name,
    isBillable: project.isBillable,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(projectHourlyRate),
    budget: Schema.encodeSync(ProjectBudgetInput)(
      projectBudget?.amount ?? null
    ),
    budgetRenewal: savedRetainerFirstDay === null ? "never" : "monthly",
    budgetRetainerFirstDay:
      savedRetainerFirstDay ??
      RetainerFirstDay.make(currentMonth(timeZone).firstDay),
    color: project.color,
    summary: project.summary,
  };

  const form = useWorkspaceForm({
    formId: "update-project",
    schema: UpdateProjectForm,
    defaultValues,
    onSubmit: ({ value }) => {
      const {
        budget,
        budgetRenewal,
        budgetRetainerFirstDay,
        ...projectValues
      } = value;

      const { hourlyRate, ...patch } = changedValues(
        { ...project, hourlyRate: projectHourlyRate },
        projectValues
      );

      const nextProjectBudget =
        budget === null
          ? null
          : {
              amount: budget,
              renewal: projectBudgetRenewal(
                budgetRenewal,
                budgetRetainerFirstDay
              ),
            };

      const commands = [
        ...(Object.keys(patch).length === 0
          ? []
          : [UpdateProjectCommand.make({ projectId: project.id, patch })]),
        ...(hourlyRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                target: rateTarget,
                amount: hourlyRate,
              }),
            ]),
        ...(Equal.equals(savedProjectBudget, nextProjectBudget)
          ? []
          : [
              SetProjectBudgetCommand.make({
                projectId: project.id,
                budget: nextProjectBudget,
              }),
            ]),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return Effect.void;
      }

      return withExitToast(mutateWorkspace(commands), {
        success: "Project updated",
        failure: "Couldn't update project",
        errorMessages: {
          "project/ProjectNotFoundError": "This project no longer exists.",
          "client/ClientNotFoundError": "The selected client no longer exists.",
          "project/ClientNotAssignableError":
            "Archived clients can't be assigned to projects.",
        },
      });
    },
  });

  return (
    <form.AppForm>
      <AppPage render={<form.Form />}>
        <AppPageHeader>
          <AppPageHeaderStart>
            <AppBreadcrumbs
              links={[
                {
                  label: "Projects",
                  linkOptions: {
                    from: "/$workspaceSlug",
                    to: "/$workspaceSlug/projects",
                  },
                },
              ]}
              page={project.name}
            />
          </AppPageHeaderStart>
          <AppPageHeaderEnd>
            <RecordActions
              id={project.id}
              title={project.name}
              actions={projectActions}
              subject={project}
              variant="ghost"
            />
          </AppPageHeaderEnd>
        </AppPageHeader>
        <AppPageToolbar>
          <form.SubmitButton variant="primary" size="sm">
            Update project
          </form.SubmitButton>
          <ProjectPropertiesPanelToggle />
        </AppPageToolbar>
        <AppPageBody>
          <AppPageContent width="narrow" paddingTop="none">
            <div {...stylex.props(styles.content)}>
              <div {...stylex.props(styles.projectHeading)}>
                <form.AppField
                  name="color"
                  children={(field) => (
                    <field.ColorPicker
                      label={{
                        children: "Color",
                        xstyle: a11yStyles.visuallyHidden,
                      }}
                    />
                  )}
                />
                <form.AppField
                  name="name"
                  children={(field) => (
                    <field.Input
                      field={{
                        xstyle: styles.nameField,
                      }}
                      label={{
                        children: "Name",
                        xstyle: a11yStyles.visuallyHidden,
                      }}
                      input={{ type: "text", size: "xl", variant: "ghost" }}
                    />
                  )}
                />
              </div>
              <form.AppField
                name="summary"
                children={(field) => (
                  <field.Textarea
                    label={{
                      children: "Summary",
                      xstyle: a11yStyles.visuallyHidden,
                    }}
                    textarea={{
                      variant: "ghost",
                      placeholder: "Add a short summary...",
                    }}
                  />
                )}
              />
              <ProjectBudgetSection project={project} />
              <ProjectSpendSection projectId={project.id} />
            </div>
          </AppPageContent>
          <ProjectPropertiesPanel>
            <ProjectPropertiesCard form={form} />
            <ProjectRetainerHistory project={project} />
          </ProjectPropertiesPanel>
        </AppPageBody>
      </AppPage>
    </form.AppForm>
  );
}
