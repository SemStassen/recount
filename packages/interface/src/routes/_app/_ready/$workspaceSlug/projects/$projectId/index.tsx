import { ProjectId } from "@recount/kernel";
import { Project } from "@recount/modules/project";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { useToastManager } from "@recount/ui/toast";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Effect, Exit, Option, Schema } from "effect";
import { AsyncResult, AtomRegistry } from "effect/unstable/reactivity";

import { listClientsQuery } from "#atoms/clients.ts";
import { getProjectQuery, updateProjectMutation } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
  useWorkspaceAtomSuspense,
} from "#atoms/workspace-scope.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageBreadcrumbs,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { deleteProjectDialogHandle } from "#features/project/delete-project-dialog.tsx";
import { appRuntime } from "#lib/services/runtime.ts";
import { changedValues } from "#lib/utils/changed-values.ts";

const updateProjectSchema = Schema.Struct({
  clientId: Project.fields.clientId,
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  color: Project.fields.color,
  summary: Project.fields.summary,
});

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/projects/$projectId/"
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

function RouteComponent() {
  const { projectId } = Route.useParams();
  const toastManager = useToastManager();

  const project = useWorkspaceAtomSuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const clients = useWorkspaceAtomValue(listClientsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const updateProject = useWorkspaceAtomSet(updateProjectMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof updateProjectSchema.Encoded = {
    clientId: project.clientId,
    name: project.name,
    isBillable: project.isBillable,
    color: project.color,
    summary: project.summary,
  };

  const form = useAppForm({
    formId: "update-project",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(updateProjectSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(updateProjectSchema)(value)
      );

      const patch = changedValues(project, input);

      const exit = await updateProject({
        payload: {
          id: project.id,
          patch,
        },
      });

      Exit.match(exit, {
        onSuccess: () => {
          toastManager.add({
            type: "success",
            title: "Project updated",
          });
        },
        onFailure: () => {
          toastManager.add({
            type: "error",
            title: "Couldn't update project",
          });
        },
      });
    },
  });

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppPageBreadcrumbs>
            <Link from="/$workspaceSlug" to="/$workspaceSlug/projects">
              Projects
            </Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{project.name}</span>
          </AppPageBreadcrumbs>
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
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
      <AppPageContent size="container">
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
          </div>
          <Button type="submit" variant="primary">
            Update project
          </Button>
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
    flexDirection: "row",
  },
  nameField: {
    flex: 1,
    minWidth: 0,
  },
  properties: {
    gap: $spacing[6],
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
  },
});
