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
import { Effect, Schema } from "effect";

import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const createActivityDialogHandle = createDialogHandle();

const openCreatedActivity = Effect.fnUntraced(function* (activity: Activity) {
  if (!createActivityDialogHandle.isOpen) {
    return;
  }

  createActivityDialogHandle.close();

  yield* navigateTo({
    from: "/$workspaceSlug",
    to: "/$workspaceSlug/activities/$activityId",
    params: { activityId: activity.id },
  });
});

const CreateActivityForm = Schema.Struct({
  name: Activity.fields.name,
});

export function CreateActivityDialog() {
  const form = useWorkspaceForm({
    formId: "create-activity",
    schema: CreateActivityForm,
    defaultValues: {
      name: "",
    },
    onSubmit: ({ value }) =>
      withExitToast(mutateWorkspace(CreateActivityCommand.make(value)), {
        failure: "Couldn't create activity",
      }).pipe(Effect.tap(openCreatedActivity)),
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
