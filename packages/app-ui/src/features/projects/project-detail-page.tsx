import { useAtom } from "@effect/atom-react";
import {
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { UpdateProjectCommand } from "@recount/domain/project";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Option, Schema } from "effect";

import { getProjectQuery } from "#atoms/projects.ts";
import { projectDetailsPanelOpenAtom } from "#atoms/settings.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useManageableBilling } from "#hooks/use-manageable-billing.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { HourlyRateInput } from "#lib/hourly-rate-input.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { deleteProjectDialogHandle } from "./delete-project-dialog.tsx";
import { ProjectPropertiesPanel } from "./project-properties-panel.tsx";
import { UpdateProjectForm } from "./update-project-form.ts";
import type { UpdateProjectFormValues } from "./update-project-form.ts";
import { useProjectArchive } from "./use-project-archive.ts";

const projectRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/"
);

const styles = stylex.create({
  body: {
    flex: 1,
    overflow: "hidden",
    display: "flex",
    position: "relative",
    minHeight: 0,
  },
  actions: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    insetBlockStart: $spacing[2],
    insetInlineEnd: $spacing[4],
    position: "absolute",
  },
  main: {
    flex: 1,
    display: "flex",
    minWidth: 0,
  },
  content: {
    gap: $spacing[8],
    display: "flex",
    flexDirection: "column",
  },
  heading: {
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
});

export function ProjectDetailPage() {
  const { projectId } = projectRoute.useParams();
  const exitToast = useExitToast();

  const project = useWorkspaceAtomSuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const manageableBilling = useManageableBilling();

  const rateTarget = HourlyRateTarget.cases.Project.make({
    projectId: project.id,
  });

  const projectRate = Option.match(manageableBilling, {
    onNone: () => null,
    onSome: ({ hourlyRates }) => ownHourlyRate(hourlyRates, rateTarget),
  });

  const update = usePushCommands();
  const [isPanelOpen, setIsPanelOpen] = useAtom(projectDetailsPanelOpenAtom);

  const projectArchive = useProjectArchive();

  const defaultValues: UpdateProjectFormValues = {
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
      <form.AppForm>
        <form.Form {...stylex.props(styles.body)}>
          <div {...stylex.props(styles.main)}>
            <AppPageContent width="wide">
              <div {...stylex.props(styles.content)}>
                <div {...stylex.props(styles.heading)}>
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
                </div>
              </div>
            </AppPageContent>
          </div>
          <div {...stylex.props(styles.actions)}>
            <form.SubmitButton variant="primary" size="sm">
              Update project
            </form.SubmitButton>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={isPanelOpen ? "Close properties" : "Open properties"}
              aria-expanded={isPanelOpen}
              onClick={() => {
                setIsPanelOpen(!isPanelOpen);
              }}
            >
              <Icons.PanelRight />
            </Button>
          </div>
          <ProjectPropertiesPanel form={form} />
        </form.Form>
      </form.AppForm>
    </AppPage>
  );
}
