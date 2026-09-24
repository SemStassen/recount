import { Client } from "@recount/modules/client";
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

import { createClientMutation } from "#atoms/clients.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { appRuntime } from "#lib/services/runtime.ts";

const workspaceRoute = getRouteApi("/_app/_ready/$workspaceSlug");

const createClientSchema = Schema.Struct({
  name: Client.fields.name,
});

export const createClientDialogHandle = DialogCreateHandle();

export function CreateClientDialog() {
  const navigate = workspaceRoute.useNavigate();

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

      const exit = await createClient({
        payload: {
          name: input.name,
        },
      });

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
        onFailure: () => {
          console.error("Create client failure");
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
            <Button type="submit" variant="primary">
              Create client
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
