import { Client } from "@recount/domain/client";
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
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { createClientMutation } from "#atoms/clients.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

const createClientSchema = Schema.Struct({
  name: Client.fields.name,
});

export const createClientDialogHandle = DialogCreateHandle();

export function CreateClientDialog() {
  const navigate = workspaceRoute.useNavigate();

  const toastManager = useToastManager();

  const createClient = useWorkspaceAtomSet(createClientMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof createClientSchema.Encoded = {
    name: "",
  };

  const form = useAppForm({
    formId: "create-client",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(createClientSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(createClientSchema)(value)
      );

      const exit = await createClient(input);

      Exit.match(exit, {
        onSuccess: (client) => {
          createClientDialogHandle.close();
          void navigate({
            to: "/$workspaceSlug/clients/$clientId",
            params: {
              clientId: client.id,
            },
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't create client",
            description: failureMessage(cause, {}),
          });
        },
      });
    },
  });

  return (
    <Dialog handle={createClientDialogHandle}>
      <DialogContent>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>New client</DialogTitle>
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
                Create client
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
