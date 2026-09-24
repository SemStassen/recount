import { Activity } from "@recount/modules/activity";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogContent,
  DialogCreateHandle,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { createActivityMutation } from "#atoms/activities.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { appRuntime } from "#lib/services/runtime.ts";

const workspaceRoute = getRouteApi("/_app/_ready/$workspaceSlug");

const createActivitySchema = Schema.Struct({
  name: Activity.fields.name,
});

export const createActivityDialogHandle = DialogCreateHandle();

export function CreateActivityDialog() {
  const navigate = workspaceRoute.useNavigate();

  const createActivity = useWorkspaceAtomSet(createActivityMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof createActivitySchema.Encoded = {
    name: "",
  };

  const form = useAppForm({
    formId: "create-activity",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(createActivitySchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(createActivitySchema)(value)
      );

      const exit = await createActivity({
        payload: {
          name: input.name,
        },
      });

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
        onFailure: () => {
          console.error("Create activity failure");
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
            <Button type="submit" variant="primary">
              Create activity
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
