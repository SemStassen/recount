import {
  Activity,
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "@recount/domain/activity";
import { ActivityId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { useToastManager } from "@recount/ui/toast";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Exit, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getActivityQuery } from "#atoms/activities.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { deleteActivityDialogHandle } from "#features/activity/delete-activity-dialog.tsx";
import { useCommitForm } from "#hooks/use-commit-form.ts";
import { usePushCommand } from "#hooks/use-push-command.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

const ActivityFields = Schema.Struct({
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
  "activity/ActivityNotFoundError": "This activity no longer exists.",
};

function RouteComponent() {
  const { activityId } = Route.useParams();
  const toastManager = useToastManager();

  const activity = useWorkspaceAtomSuspense((workspaceId) =>
    getActivityQuery(workspaceId, { id: activityId })
  );

  const pushCommand = usePushCommand();

  const handleArchiveActivity = async () => {
    const exit = await pushCommand(
      ArchiveActivityCommand.make({
        input: {
          id: activity.id,
        },
      })
    );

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
    const exit = await pushCommand(
      UnarchiveActivityCommand.make({
        input: {
          id: activity.id,
        },
      })
    );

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

  const form = useCommitForm({
    formId: "update-activity",
    schema: ActivityFields,
    value: activity,
    toCommand: (patch) =>
      UpdateActivityCommand.make({ input: { id: activity.id, patch } }),
    failureTitle: "Couldn't update activity",
    failureMessages: activityFailureMessages,
  });

  return (
    <AppPage>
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
        <div {...stylex.props(styles.fields)}>
          <form.AppField
            name="name"
            children={(field) => (
              <field.Input
                label={{ children: "Name", xstyle: a11yStyles.visuallyHidden }}
                input={{ type: "text", size: "xl", variant: "ghost" }}
              />
            )}
          />
        </div>
      </AppPageContent>
    </AppPage>
  );
}

const styles = stylex.create({
  fields: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
});
