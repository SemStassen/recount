import {
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { SetProjectBudgetCommand } from "@recount/domain/budget";
import { UpdateProjectCommand } from "@recount/domain/project";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Option, Schema, Effect } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { usePageActions } from "#action/page-actions.ts";
import { getManageableBillingQuery } from "#atoms/billing.ts";
import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { getProjectQuery } from "#atoms/project.ts";
import { useWorkspaceAtomSuspense } from "#atoms/use-workspace-atom.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageBody,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageToolbar,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { HourlyRateInput, ProjectBudgetInput } from "#lib/amount-input.ts";
import { showExitToast } from "#runtime/ui-services.ts";
import { changedValues } from "#utils/changed-values.ts";

import { projectActions, projectDetailActions } from "./project-actions.ts";
import { ProjectBudgetSection } from "./project-budget-section.tsx";
import {
  ProjectPropertiesPanel,
  ProjectPropertiesPanelToggle,
} from "./project-properties-panel.tsx";
import { ProjectSpendSection } from "./project-spend-section.tsx";
import { UpdateProjectForm } from "./update-project-form-schema.ts";
import type { UpdateProjectFormValues } from "./update-project-form-schema.ts";

const projectRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/"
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

export function ProjectDetailPage() {
  const { projectId } = projectRoute.useParams();

  const project = useWorkspaceAtomSuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const manageableBilling = useWorkspaceAtomSuspense(getManageableBillingQuery);

  const rateTarget = HourlyRateTarget.cases.Project.make({
    projectId: project.id,
  });

  const projectHourlyRate = Option.match(manageableBilling, {
    onNone: () => null,
    onSome: ({ hourlyRates }) => ownHourlyRate(hourlyRates, rateTarget),
  });

  const viewableProjectBurns = useWorkspaceAtomSuspense(
    listViewableProjectBurnsQuery
  );

  const projectBudget = Option.match(viewableProjectBurns, {
    onNone: () => null,
    onSome: (projectBurnByProject) =>
      projectBurnByProject.get(project.id)?.budget ?? null,
  });

  usePageActions(project.id, project.name, projectDetailActions, project);

  const defaultValues: UpdateProjectFormValues = {
    clientId: project.clientId,
    name: project.name,
    isBillable: project.isBillable,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(projectHourlyRate),
    budget: Schema.encodeSync(ProjectBudgetInput)(projectBudget),
    color: project.color,
    summary: project.summary,
  };

  const form = useAppForm({
    formId: "update-project",
    schema: UpdateProjectForm,
    defaultValues,
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const { hourlyRate, budget, ...patch } = changedValues(
        { ...project, hourlyRate: projectHourlyRate, budget: projectBudget },
        value
      );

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
        ...(budget === undefined
          ? []
          : [
              SetProjectBudgetCommand.make({
                projectId: project.id,
                amount: budget,
              }),
            ]),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = yield* Effect.exit(mutateWorkspace(commands));

      yield* showExitToast(exit, {
        success: "Project updated",
        failure: "Couldn't update project",
        errorMessages: {
          "project/ProjectNotFoundError": "This project no longer exists.",
          "client/ClientNotFoundError": "The selected client no longer exists.",
          "project/ClientNotAssignableError":
            "Archived clients can't be assigned to projects.",
        },
      });
    }),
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
            {projectActions.map((action) => (
              <ActionButton
                key={action.id}
                action={action}
                subject={project}
                variant="ghost"
              />
            ))}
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
              <ProjectBudgetSection projectId={project.id} />
              <ProjectSpendSection projectId={project.id} />
            </div>
          </AppPageContent>
          <ProjectPropertiesPanel form={form} />
        </AppPageBody>
      </AppPage>
    </form.AppForm>
  );
}
