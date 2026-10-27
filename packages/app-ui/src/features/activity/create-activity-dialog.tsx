import { Activity } from "@recount/domain/activity";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogContent,
  createDialogHandle,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { createActivityMutation } from "#atoms/activities.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

const CreateActivityForm = Schema.Struct({
  name: Activity.fields.name,
});

export const createActivityDialogHandle = createDialogHandle();

export function CreateActivityDialog() {
  const navigate = workspaceRoute.useNavigate();

  const toastManager = useToastManager();

  const createActivity = useWorkspaceAtomSet(createActivityMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof CreateActivityForm.Encoded = {
    name: "",
  };

  const form = useAppForm({
    formId: "create-activity",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(CreateActivityForm),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(CreateActivityForm)(value)
      );

      const exit = await createActivity(input);

      Exit.match(exit, {
        onSuccess: (activity) => {
          createActivityDialogHandle.close();
          void navigate({
            to: "/$workspaceSlug/activities/$activityId",
            params: {
              activityId: activity.id,
            },
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't create activity",
            description: failureMessage(cause, {}),
          });
        },
      });
    },
  });

  return (
    <Dialog handle={createActivityDialogHandle}>
      <DialogContent>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
        >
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
            <form.AppForm>
              <form.SubmitButton variant="primary">
                Create activity
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
