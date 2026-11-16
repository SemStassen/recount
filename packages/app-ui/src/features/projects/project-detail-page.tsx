import {
  effectiveHourlyRate,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { SetProjectBudgetCommand } from "@recount/domain/budget";
import { Project, UpdateProjectCommand } from "@recount/domain/project";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Option, Schema } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { getProjectQuery } from "#atoms/projects.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { ProjectBudgetCard } from "#features/budgets/project-budget-card.tsx";
import { getViewableProjectBurnsQuery } from "#features/budgets/project-burns-state.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { HourlyRateInput, ProjectBudgetInput } from "#lib/amount-input.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { deleteProjectDialogHandle } from "./delete-project-dialog.tsx";
import { useProjectArchive } from "./use-project-archive.ts";

const UpdateProjectForm = Schema.Struct({
  clientId: Project.fields.clientId,
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  hourlyRate: HourlyRateInput,
  budget: ProjectBudgetInput,
  color: Project.fields.color,
  summary: Project.fields.summary,
});

const projectRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/"
);

const styles = stylex.create({
  content: {
    gap: $spacing[8],
    display: "flex",
    flexDirection: "column",
  },
  form: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  projectHeading: {
    gap: $spacing[2],
    display: "flex",
  },
  nameField: {
    flex: 1,
    minWidth: 0,
  },
  properties: {
    gap: $spacing[6],
    display: "flex",
    flexWrap: "wrap",
  },
});

export function ProjectDetailPage() {
  const { projectId } = projectRoute.useParams();
  const exitToast = useExitToast();

  const project = useWorkspaceAtomSuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const viewableBilling = useWorkspaceAtomSuspense(getViewableBillingQuery);
  const canManageBilling = useWorkspacePermission("manageBilling");
  const editableBilling = canManageBilling ? viewableBilling : Option.none();
  const viewableBurns = useWorkspaceAtomSuspense(getViewableProjectBurnsQuery);
  const editableBurns = canManageBilling ? viewableBurns : Option.none();

  const rateTarget = HourlyRateTarget.cases.Project.make({
    projectId: project.id,
  });

  const projectRate = Option.match(editableBilling, {
    onNone: () => null,
    onSome: ({ hourlyRates }) => ownHourlyRate(hourlyRates, rateTarget),
  });

  const projectBudget = Option.match(editableBurns, {
    onNone: () => null,
    onSome: ({ forProject }) => forProject(project.id).budget,
  });

  const update = usePushCommands();

  const projectArchive = useProjectArchive();

  const defaultValues: typeof UpdateProjectForm.Encoded = {
    clientId: project.clientId,
    name: project.name,
    isBillable: project.isBillable,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(projectRate),
    budget: Schema.encodeSync(ProjectBudgetInput)(projectBudget),
    color: project.color,
    summary: project.summary,
  };

  const form = useAppForm({
    formId: "update-project",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateProjectForm),
    },
    onSubmit: async ({ value }) => {
      const decoded = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateProjectForm)(value)
      );

      const { hourlyRate, budget, ...patch } = changedValues(
        { ...project, hourlyRate: projectRate, budget: projectBudget },
        decoded
      );

      const commands = [
        ...(Object.keys(patch).length === 0
          ? []
          : [UpdateProjectCommand.make({ input: { id: project.id, patch } })]),
        ...(hourlyRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                input: { target: rateTarget, amount: hourlyRate },
              }),
            ]),
        ...(budget === undefined
          ? []
          : [
              SetProjectBudgetCommand.make({
                input: { projectId: project.id, amount: budget },
              }),
            ]),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = await update.pushCommands(commands);

      exitToast(exit, {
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
    <AppPage>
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
          {project.archivedAt == null ? (
            <Button
              variant="ghost"
              disabled={projectArchive.isPending}
              onClick={() => {
                void projectArchive.archive(project.id);
              }}
            >
              <Icons.Archive />
              Archive
            </Button>
          ) : (
            <Button
              variant="ghost"
              disabled={projectArchive.isPending}
              onClick={() => {
                void projectArchive.unarchive(project.id);
              }}
            >
              <Icons.Unarchive />
              Unarchive
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              deleteProjectDialogHandle.openWithPayload(project.id);
            }}
          >
            <Icons.Delete />
            Delete
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="wide">
        <div {...stylex.props(styles.content)}>
          <form.AppForm>
            <form.Form {...stylex.props(styles.form)}>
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
              <div {...stylex.props(styles.properties)}>
                <form.AppField
                  name="clientId"
                  children={(field) => (
                    <field.Select
                      label={{ children: "Client" }}
                      select={{
                        items: [
                          { label: "No client", value: null },
                          ...clients.map((c) => ({
                            label: c.name,
                            value: c.id,
                          })),
                        ],
                      }}
                    />
                  )}
                />
                <form.AppField
                  name="isBillable"
                  children={(field) => (
                    <field.Switch label={{ children: "Billable" }} />
                  )}
                />
                {Option.match(editableBilling, {
                  onNone: () => null,
                  onSome: ({ settings, hourlyRates }) => (
                    <>
                      <form.Subscribe
                        selector={(state) =>
                          Schema.decodeSync(UpdateProjectForm.fields.clientId)(
                            state.values.clientId
                          )
                        }
                        children={(clientId) => (
                          <form.AppField
                            name="hourlyRate"
                            children={(field) => (
                              <field.InputGroup
                                label={{ children: "Rate" }}
                                prefix={
                                  makeMoneyFormat(settings.currency).symbol
                                }
                                suffix="per hour"
                                input={{
                                  placeholder: Schema.encodeSync(
                                    HourlyRateInput
                                  )(
                                    effectiveHourlyRate(hourlyRates, {
                                      projectId: null,
                                      clientId,
                                    })
                                  ),
                                }}
                              />
                            )}
                          />
                        )}
                      />
                      <form.AppField
                        name="budget"
                        children={(field) => (
                          <field.InputGroup
                            label={{ children: "Budget" }}
                            prefix={makeMoneyFormat(settings.currency).symbol}
                            input={{ placeholder: "No budget" }}
                          />
                        )}
                      />
                    </>
                  ),
                })}
              </div>
              <form.SubmitButton variant="primary">
                Update project
              </form.SubmitButton>
            </form.Form>
          </form.AppForm>
          <ProjectBudgetCard projectId={project.id} />
        </div>
      </AppPageContent>
    </AppPage>
  );
}
