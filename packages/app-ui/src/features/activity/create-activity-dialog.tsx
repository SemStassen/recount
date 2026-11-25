import { Activity, CreateActivityCommand } from "@recount/domain/activity";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  createDialogHandle,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import { Exit, Schema, Effect } from "effect";

import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { workspaceRoute } from "#lib/workspace-route.ts";
import { navigateTo, showExitToast } from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";

export const createActivityDialogHandle = createDialogHandle();

const CreateActivityForm = Schema.Struct({
  name: Activity.fields.name,
});

export function CreateActivityDialog() {
  const { workspaceSlug } = workspaceRoute.useParams();

  const form = useAppForm({
    formId: "create-activity",
    schema: CreateActivityForm,
    defaultValues: {
      name: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const command = CreateActivityCommand.make({ input: value });
      const exit = yield* Effect.exit(pushCommands([command]));

      yield* showExitToast(exit, {
        failure: "Couldn't create activity",
      });

      if (Exit.isSuccess(exit)) {
        createActivityDialogHandle.close();
        yield* navigateTo({
          to: "/$workspaceSlug/activities/$activityId",
          params: { workspaceSlug, activityId: command.input.id },
        });
      }
    }),
  });

  return (
    <Dialog handle={createActivityDialogHandle}>
      <AppDialogContent>
        <form.AppForm>
          <form.Form>
            <DialogHeader>
              <DialogTitle>New activity</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <form.AppField
                name="name"
                children={(field) => (
                  <field.Input
                    label={{ children: "Name" }}
                    input={{ type: "text" }}
                  />
                )}
              />
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost">Cancel</Button>} />
              <form.SubmitButton variant="primary">
                Create activity
              </form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </AppDialogContent>
    </Dialog>
  );
}
