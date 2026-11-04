import {
  effectiveHourlyRate,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import {
  Project,
  ArchiveProjectCommand,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "@recount/domain/project";
import { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Array, Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { getProjectQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { HourlyRateInput } from "#features/billing/hourly-rate-input.ts";
import { deleteProjectDialogHandle } from "#features/project/delete-project-dialog.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useMoneyFormat } from "#hooks/use-money-format.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

const UpdateProjectForm = Schema.Struct({
  clientId: Project.fields.clientId,
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  hourlyRate: HourlyRateInput,
  color: Project.fields.color,
  summary: Project.fields.summary,
});

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ projectId: ProjectId }))(params).pipe(
        Option.getOrThrowWith(() => notFound())
      ),
  },
  loader: async ({ context: { workspaceId }, params }) => {
    const project = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getProjectQuery(workspaceId, { id: params.projectId })
      ).pipe(
        Effect.catchTag("rpc/v1/ProjectNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (project === null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return { project };
  },
  component: RouteComponent,
});

const projectFailureMessages = {
  "project/ProjectNotFoundError": "This project no longer exists.",
};

function RouteComponent() {
  const { projectId } = Route.useParams();
  const exitToast = useExitToast();

  const project = useWorkspaceAtomSuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const moneyFormat = useMoneyFormat();

  const rateTarget = HourlyRateTarget.cases.Project.make({
    projectId: project.id,
  });

  const projectRate = ownHourlyRate(billing.hourlyRates, rateTarget);

  const { pushCommands } = usePushCommands();

  const archiving = usePushCommands();

  const handleArchiveProject = async () => {
    const exit = await archiving.pushCommands([
      ArchiveProjectCommand.make({ input: { id: project.id } }),
    ]);

    exitToast(exit, {
      success: "Project archived",
      failure: "Couldn't archive project",
      errorMessages: projectFailureMessages,
    });
  };

  const handleUnarchiveProject = async () => {
    const exit = await archiving.pushCommands([
      UnarchiveProjectCommand.make({ input: { id: project.id } }),
    ]);

    exitToast(exit, {
      success: "Project unarchived",
      failure: "Couldn't unarchive project",
      errorMessages: projectFailureMessages,
    });
  };

  const defaultValues: typeof UpdateProjectForm.Encoded = {
    clientId: project.clientId,
    name: project.name,
    isBillable: project.isBillable,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(projectRate),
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

      const { hourlyRate, ...patch } = changedValues(
        { ...project, hourlyRate: projectRate },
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
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = await pushCommands(commands);

      exitToast(exit, {
        success: "Project updated",
        failure: "Couldn't update project",
        errorMessages: {
          ...projectFailureMessages,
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
              disabled={archiving.isPending}
              onClick={handleArchiveProject}
            >
              <Icons.Archive />
              Archive
            </Button>
          ) : (
            <Button
              variant="ghost"
              disabled={archiving.isPending}
              onClick={handleUnarchiveProject}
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
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          {...stylex.props(styles.form)}
        >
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
                      ...clients.map((c) => ({ label: c.name, value: c.id })),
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
                      prefix={moneyFormat.symbol}
                      suffix="per hour"
                      input={{
                        placeholder: Schema.encodeSync(HourlyRateInput)(
                          effectiveHourlyRate(billing.hourlyRates, {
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
          </div>
          <form.AppForm>
            <form.SubmitButton variant="primary">
              Update project
            </form.SubmitButton>
          </form.AppForm>
        </Form>
      </AppPageContent>
    </AppPage>
  );
}

const styles = stylex.create({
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
