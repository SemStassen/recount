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
import { Effect, Schema } from "effect";

import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { useIsMounted } from "#hooks/use-is-mounted.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const createClientDialogHandle = createDialogHandle();

const CreateClientForm = Schema.Struct({
  name: Client.fields.name,
});

function CreateClientDialogForm() {
  const isMounted = useIsMounted();

  const form = useWorkspaceForm({
    formId: "create-client",
    schema: CreateClientForm,
    defaultValues: {
      name: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const client = yield* withExitToast(
        mutateWorkspace(CreateClientCommand.make(value)),
        {
          success: () =>
            isMounted()
              ? undefined
              : { type: "success", title: "Client created" },
          failure: "Couldn't create client",
        }
      );

      if (!isMounted()) {
        return;
      }

      createClientDialogHandle.close();

      yield* navigateTo({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/clients/$clientId",
        params: { clientId: client.id },
      });
    }),
  });

  return (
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
          <form.SubmitButton variant="primary">Create client</form.SubmitButton>
        </DialogFooter>
      </form.Form>
    </form.AppForm>
  );
}

export function CreateClientDialog() {
  return (
    <Dialog handle={createClientDialogHandle}>
      <AppDialogContent>
        <CreateClientDialogForm />
      </AppDialogContent>
    </Dialog>
  );
}
