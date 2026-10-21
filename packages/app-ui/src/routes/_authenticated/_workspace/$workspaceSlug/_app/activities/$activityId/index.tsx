import { Activity } from "@recount/domain/activity";
import { ActivityId } from "@recount/kernel";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@recount/ui/breadcrumb";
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
import { AtomRegistry } from "effect/reactivity";

import {
  archiveActivityMutation,
  getActivityQuery,
  unarchiveActivityMutation,
  updateActivityMutation,
} from "#atoms/activities.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { deleteActivityDialogHandle } from "#features/activity/delete-activity-dialog.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

const updateActivitySchema = Schema.Struct({
  name: Activity.fields.name,
});

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities/$activityId/"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ activityId: ActivityId }))(
        params
      ).pipe(Option.getOrThrowWith(() => notFound())),
  },
  loader: async ({ context: { workspace }, params }) => {
    const activity = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getActivityQuery(workspace.id, { id: params.activityId })
      ).pipe(
        Effect.catchTag("rpc/v1/ActivityNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (activity === null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return { activity };
  },
  component: RouteComponent,
});

const activityFailureMessages = {
  "rpc/v1/ActivityNotFoundError": "This activity no longer exists.",
};

function RouteComponent() {
  const { activityId } = Route.useParams();
  const toastManager = useToastManager();

  const activity = useWorkspaceAtomSuspense((workspaceId) =>
    getActivityQuery(workspaceId, { id: activityId })
  );

  const updateActivity = useWorkspaceAtomSet(updateActivityMutation, {
    mode: "promiseExit",
  });

  const archiveActivity = useWorkspaceAtomSet(archiveActivityMutation, {
    mode: "promiseExit",
  });

  const unarchiveActivity = useWorkspaceAtomSet(unarchiveActivityMutation, {
    mode: "promiseExit",
  });

  const handleArchiveActivity = async () => {
    const exit = await archiveActivity({
      id: activity.id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        toastManager.add({
          type: "success",
          title: "Activity archived",
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't archive activity",
          description: failureMessage(cause, activityFailureMessages),
        });
      },
    });
  };

  const handleUnarchiveActivity = async () => {
    const exit = await unarchiveActivity({
      id: activity.id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        toastManager.add({
          type: "success",
          title: "Activity unarchived",
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't unarchive activity",
          description: failureMessage(cause, activityFailureMessages),
        });
      },
    });
  };

  const defaultValues: typeof updateActivitySchema.Encoded = {
    name: activity.name,
  };

  const form = useAppForm({
    formId: "update-activity",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(updateActivitySchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(updateActivitySchema)(value)
      );

      const patch = changedValues(activity, input);

      const exit = await updateActivity({
        id: activity.id,
        patch,
      });

      Exit.match(exit, {
        onSuccess: () => {
          toastManager.add({
            type: "success",
            title: "Activity updated",
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't update activity",
            description: failureMessage(cause, activityFailureMessages),
          });
        },
      });
    },
  });

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink
                  render={
                    <Link
                      from="/$workspaceSlug"
                      to="/$workspaceSlug/activities"
                    />
                  }
                >
                  Activities
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{activity.name}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          {activity.archivedAt ? (
            <Button variant="ghost" onClick={handleUnarchiveActivity}>
              <Icons.Unarchive />
              Unarchive
            </Button>
          ) : (
            <Button variant="ghost" onClick={handleArchiveActivity}>
              <Icons.Archive />
              Archive
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              deleteActivityDialogHandle.openWithPayload(activity.id);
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
          <form.AppField
            name="name"
            children={(field) => (
              <field.Input
                label={{ children: "Name", xstyle: a11yStyles.visuallyHidden }}
                input={{ type: "text", size: "xl", variant: "ghost" }}
              />
            )}
          />
          <Button type="submit" variant="primary">
            Update activity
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
});
