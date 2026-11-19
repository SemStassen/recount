import { Activity, UpdateActivityCommand } from "@recount/domain/activity";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Schema } from "effect";

import { getActivityQuery } from "#atoms/activity.ts";
import { ActionButton } from "#components/action-button.tsx";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageToolbar,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { useActionScope } from "#hooks/use-action-scope.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";
import { changedValues } from "#utils/changed-values.ts";

import { activityActions } from "./activity-actions.ts";

const UpdateActivityForm = Schema.Struct({
  name: Activity.fields.name,
});

const activityRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities/$activityId/"
);

const styles = stylex.create({
  fields: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
});

export function ActivityDetailPage() {
  const { activityId } = activityRoute.useParams();
  const exitToast = useExitToast();

  const activity = useWorkspaceAtomSuspense((workspaceId) =>
    getActivityQuery(workspaceId, { id: activityId })
  );

  const update = usePushCommands();

  useActionScope(activity.name, activityActions, activity);

  const defaultValues: typeof UpdateActivityForm.Encoded = {
    name: activity.name,
  };

  const form = useAppForm({
    formId: "update-activity",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateActivityForm),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateActivityForm)(value)
      );

      const patch = changedValues(activity, input);

      if (Object.keys(patch).length === 0) {
        return;
      }

      const exit = await update.pushCommands([
        UpdateActivityCommand.make({ input: { id: activity.id, patch } }),
      ]);

      exitToast(exit, {
        success: "Activity updated",
        failure: "Couldn't update activity",
        errorMessages: {
          "activity/ActivityNotFoundError": "This activity no longer exists.",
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
                  label: "Activities",
                  linkOptions: {
                    from: "/$workspaceSlug",
                    to: "/$workspaceSlug/activities",
                  },
                },
              ]}
              page={activity.name}
            />
          </AppPageHeaderStart>
          <AppPageHeaderEnd>
            {activityActions.map((action) => (
              <ActionButton
                key={action.id}
                action={action}
                subject={activity}
                variant="ghost"
              />
            ))}
          </AppPageHeaderEnd>
        </AppPageHeader>
        <AppPageToolbar>
          <form.SubmitButton variant="primary" size="sm">
            Update activity
          </form.SubmitButton>
        </AppPageToolbar>
        <AppPageContent width="wide">
          <div {...stylex.props(styles.fields)}>
            <form.AppField
              name="name"
              children={(field) => (
                <field.Input
                  label={{
                    children: "Name",
                    xstyle: a11yStyles.visuallyHidden,
                  }}
                  input={{ type: "text", size: "xl", variant: "ghost" }}
                />
              )}
            />
          </div>
        </AppPageContent>
      </AppPage>
    </form.AppForm>
  );
}
