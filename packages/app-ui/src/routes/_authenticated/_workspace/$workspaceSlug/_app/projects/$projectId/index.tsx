import { effectiveHourlyRate } from "@recount/domain/billing";
import { Project } from "@recount/domain/project";
import { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { useToastManager } from "@recount/ui/toast";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Exit, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { listClientsQuery } from "#atoms/clients.ts";
import {
  archiveProjectMutation,
  getProjectQuery,
  unarchiveProjectMutation,
  updateProjectMutation,
} from "#atoms/projects.ts";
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
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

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
  loader: async ({ context: { workspace }, params }) => {
    const project = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getProjectQuery(workspace.id, { id: params.projectId })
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
  "rpc/v1/ProjectNotFoundError": "This project no longer exists.",
};

function RouteComponent() {
  const { projectId } = Route.useParams();
  const { workspace } = Route.useRouteContext();
  const toastManager = useToastManager();

  const project = useWorkspaceAtomSuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const updateProject = useWorkspaceAtomSet(updateProjectMutation, {
    mode: "promiseExit",
  });

  const archiveProject = useWorkspaceAtomSet(archiveProjectMutation, {
    mode: "promiseExit",
  });

  const unarchiveProject = useWorkspaceAtomSet(unarchiveProjectMutation, {
    mode: "promiseExit",
  });

  const handleArchiveProject = async () => {
    const exit = await archiveProject({
      id: project.id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        toastManager.add({
          type: "success",
          title: "Project archived",
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't archive project",
          description: failureMessage(cause, projectFailureMessages),
        });
      },
    });
  };

  const handleUnarchiveProject = async () => {
    const exit = await unarchiveProject({
      id: project.id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        toastManager.add({
          type: "success",
          title: "Project unarchived",
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't unarchive project",
          description: failureMessage(cause, projectFailureMessages),
        });
      },
    });
  };

  const defaultValues: typeof UpdateProjectForm.Encoded = {
    clientId: project.clientId,
    name: project.name,
    isBillable: project.isBillable,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(project.hourlyRate),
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
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateProjectForm)(value)
      );

      const patch = changedValues(project, input);

      const exit = await updateProject({
        id: project.id,
        patch,
      });

      Exit.match(exit, {
        onSuccess: () => {
          toastManager.add({
            type: "success",
            title: "Project updated",
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't update project",
            description: failureMessage(cause, {
              ...projectFailureMessages,
              "rpc/v1/ClientNotFoundError":
                "The selected client no longer exists.",
              "rpc/v1/ClientNotAssignableError":
                "Archived clients can't be assigned to projects.",
            }),
          });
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
          {project.archivedAt ? (
            <Button variant="ghost" onClick={handleUnarchiveProject}>
              <Icons.Unarchive />
              Unarchive
            </Button>
          ) : (
            <Button variant="ghost" onClick={handleArchiveProject}>
              <Icons.Archive />
              Archive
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
              selector={(state) => state.values.clientId}
              children={(clientId) => (
                <form.AppField
                  name="hourlyRate"
                  children={(field) => (
                    <field.HourlyRate
                      label={{ children: "Rate" }}
                      description={{
                        children:
                          "Leave empty to use the client or workspace rate.",
                      }}
                      currency={workspace.currency}
                      placeholder={Schema.encodeSync(HourlyRateInput)(
                        effectiveHourlyRate({
                          workspace,
                          client: clients.find(
                            (client) => client.id === clientId
                          ),
                          project: undefined,
                        })
                      )}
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
