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
import { useIsMounted } from "#hooks/use-is-mounted.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const createActivityDialogHandle = createDialogHandle();

const CreateActivityForm = Schema.Struct({
  name: Activity.fields.name,
});

function CreateActivityDialogForm() {
  const isMounted = useIsMounted();

  const form = useWorkspaceForm({
    formId: "create-activity",
    schema: CreateActivityForm,
    defaultValues: {
      name: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const activity = yield* withExitToast(
        mutateWorkspace(CreateActivityCommand.make(value)),
        {
          success: () =>
            isMounted()
              ? undefined
              : { type: "success", title: "Activity created" },
          failure: "Couldn't create activity",
        }
      );

      if (!isMounted()) {
        return;
      }

      createActivityDialogHandle.close();

      yield* navigateTo({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/activities/$activityId",
        params: { activityId: activity.id },
      });
    }),
  });

  return (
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
  );
}

export function CreateActivityDialog() {
  return (
    <Dialog handle={createActivityDialogHandle}>
      <AppDialogContent>
        <CreateActivityDialogForm />
      </AppDialogContent>
    </Dialog>
  );
}
