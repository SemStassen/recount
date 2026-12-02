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
import { Exit, Schema, Effect } from "effect";

import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { workspaceRoute } from "#lib/workspace-route.ts";
import { navigateTo, showExitToast } from "#runtime/ui-services.ts";

export const createClientDialogHandle = createDialogHandle();

const CreateClientForm = Schema.Struct({
  name: Client.fields.name,
});

export function CreateClientDialog() {
  const { workspaceSlug } = workspaceRoute.useParams();

  const form = useWorkspaceForm({
    formId: "create-client",
    schema: CreateClientForm,
    defaultValues: {
      name: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const exit = yield* Effect.exit(
        mutateWorkspace(CreateClientCommand.make(value))
      );

      yield* showExitToast(exit, {
        failure: "Couldn't create client",
      });

      if (Exit.isSuccess(exit)) {
        createClientDialogHandle.close();
        yield* navigateTo({
          to: "/$workspaceSlug/clients/$clientId",
          params: { workspaceSlug, clientId: exit.value.id },
        });
      }
    }),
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
