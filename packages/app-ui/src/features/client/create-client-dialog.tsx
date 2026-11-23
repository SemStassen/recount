import { Client, CreateClientCommand } from "@recount/domain/client";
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
import { Exit, Schema } from "effect";

import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { workspaceRoute } from "#lib/workspace-route.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

export const createClientDialogHandle = createDialogHandle();

const CreateClientForm = Schema.Struct({
  name: Client.fields.name,
});

export function CreateClientDialog() {
  const navigate = workspaceRoute.useNavigate();

  const exitToast = useExitToast();

  const pushCommands = usePushCommands();

  const form = useAppForm({
    formId: "create-client",
    schema: CreateClientForm,
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      const command = CreateClientCommand.make({ input: value });
      const exit = await pushCommands([command]);

      exitToast(exit, {
        failure: "Couldn't create client",
      });

      if (Exit.isSuccess(exit)) {
        createClientDialogHandle.close();
        void navigate({
          to: "/$workspaceSlug/clients/$clientId",
          params: {
            clientId: command.input.id,
          },
        });
      }
    },
  });

  return (
    <Dialog handle={createClientDialogHandle}>
      <AppDialogContent>
        <form.AppForm>
          <form.Form>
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
              <form.SubmitButton variant="primary">
                Create client
              </form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </AppDialogContent>
    </Dialog>
  );
}
