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

import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { workspaceRoute } from "#lib/workspace-route.ts";
import { navigateTo, showExitToast } from "#runtime/ui-services.ts";

export const createActivityDialogHandle = createDialogHandle();

const CreateActivityForm = Schema.Struct({
  name: Activity.fields.name,
});

export function CreateActivityDialog() {
  const { workspaceSlug } = workspaceRoute.useParams();

  const form = useWorkspaceForm({
    formId: "create-activity",
    schema: CreateActivityForm,
    defaultValues: {
      name: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const exit = yield* Effect.exit(
        mutateWorkspace(CreateActivityCommand.make(value))
      );

      yield* showExitToast(exit, {
        failure: "Couldn't create activity",
      });

      if (Exit.isSuccess(exit)) {
        createActivityDialogHandle.close();
        yield* navigateTo({
          to: "/$workspaceSlug/activities/$activityId",
          params: { workspaceSlug, activityId: exit.value.id },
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
