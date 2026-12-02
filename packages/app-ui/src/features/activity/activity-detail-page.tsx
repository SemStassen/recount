import { Activity, UpdateActivityCommand } from "@recount/domain/activity";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { Schema, Effect } from "effect";

import { OnScreenRecordActions } from "#action/on-screen-record-actions.tsx";
import { getActivityQuery } from "#atoms/activity.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageToolbar,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { withExitToast } from "#runtime/with-exit-toast.ts";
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

  const activity = useWorkspaceQuerySuspense((workspaceId) =>
    getActivityQuery(workspaceId, { id: activityId })
  );

  const form = useWorkspaceForm({
    formId: "update-activity",
    schema: UpdateActivityForm,
    defaultValues: {
      name: activity.name,
    },
    onSubmit: ({ value }) => {
      const patch = changedValues(activity, value);

      if (Object.keys(patch).length === 0) {
        return Effect.void;
      }

      return withExitToast(
        mutateWorkspace(
          UpdateActivityCommand.make({ activityId: activity.id, patch })
        ),
        {
          success: "Activity updated",
          failure: "Couldn't update activity",
          errorMessages: {
            "activity/ActivityNotFoundError": "This activity no longer exists.",
          },
        }
      );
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
            <OnScreenRecordActions
              id={activity.id}
              title={activity.name}
              actions={activityActions}
              subject={activity}
              variant="ghost"
            />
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
