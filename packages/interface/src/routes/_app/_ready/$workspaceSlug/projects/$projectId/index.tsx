import { ProjectId } from "@recount/kernel";
import { ProjectName } from "@recount/modules/project";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/styles.stylex";
import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import {
  createFileRoute,
  Link,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import { Effect, Exit, Option, Schema } from "effect";
import { AtomRegistry } from "effect/unstable/reactivity";

import { getProjectQuery, updateProjectMutation } from "#/atoms/projects.ts";
import { appAtomRegistry } from "#/atoms/registry.ts";
import { useWorkspaceAtomSet } from "#/atoms/workspace-scope.tsx";
import { useAppForm } from "#/components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageBreadcrumbs,
  AppPageHeader,
  AppPageActions,
} from "#/components/app-page.tsx";
import { deleteProjectDialogHandle } from "#/features/project/delete-project-dialog.tsx";
import { appRuntime } from "#/lib/services/runtime.ts";
import { changedValues } from "#/lib/utils/changed-values.ts";

const updateProjectSchema = Schema.Struct({
  name: ProjectName,
  isBillable: Schema.Boolean,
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
        getProjectQuery(workspace.id, params.projectId)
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
  const router = useRouter();
  const { workspaceSlug } = Route.useParams();
  const { project } = Route.useLoaderData();

  const updateProject = useWorkspaceAtomSet(updateProjectMutation, {
    mode: "promiseExit",
  });

  const form = useAppForm({
    formId: "update-project",
    defaultValues: {
      name: project.name,
      isBillable: project.isBillable,
    },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(updateProjectSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(updateProjectSchema)(value)
      );

      const patch = changedValues(
        { name: project.name, isBillable: project.isBillable },
        input
      );

      if (Object.keys(patch).length === 0) {
        return;
      }

      const exit = await updateProject({
        payload: {
          id: project.id,
          patch,
        },
      });

      Exit.match(exit, {
        onSuccess: () => {
          void router.invalidate({ sync: true });
        },
        onFailure: () => {
          console.error("Update project failure");
        },
      });
    },
  });

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageBreadcrumbs>
          <Link to="/$workspaceSlug/projects" params={{ workspaceSlug }}>
            Projects
          </Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{project.name}</span>
        </AppPageBreadcrumbs>
        <AppPageActions>
          <Button
            variant="ghost"
            onClick={() => {
              deleteProjectDialogHandle.openWithPayload(project.id);
            }}
          >
            <Icons.Delete />
            Delete
          </Button>
        </AppPageActions>
      </AppPageHeader>
      <AppPageContent size="container">
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          {...stylex.props(styles.form)}
        >
          <form.AppField
            name="name"
            children={(field) => (
              <field.Input
                label={{ children: "Name", xstyle: a11yStyles.visuallyHidden }}
                input={{ type: "text", size: "xl", variant: "ghost" }}
              />
            )}
          />
          <form.AppField
            name="isBillable"
            children={(field) => (
              <field.Switch label={{ children: "Billable" }} />
            )}
          />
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
    gap: spacingVars[3],
    display: "flex",
    flexDirection: "column",
  },
});
