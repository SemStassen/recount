import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  createDialogHandle,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Form } from "@recount/ui/form";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Schema } from "effect";

import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";

import { sendSupportMessageMutation } from "./support-message-mutation.ts";

const SupportMessageForm = Schema.Struct({ message: Schema.NonEmptyString });

export const supportDialogHandle = createDialogHandle();

export function SupportDialog() {
  const toastManager = useToastManager();

  const sendSupportMessage = useWorkspaceAtomSet(sendSupportMessageMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof SupportMessageForm.Encoded = { message: "" };

  const form = useAppForm({
    formId: "support-message",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(SupportMessageForm),
    },
    onSubmit: async ({ value }) => {
      const exit = await sendSupportMessage(value);

      Exit.match(exit, {
        onSuccess: () => {
          supportDialogHandle.close();
          form.reset();
          toastManager.add({ type: "success", title: "Message sent" });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't send message",
            description: failureMessage(cause, {}),
          });
        },
      });
    },
  });

  return (
    <Dialog handle={supportDialogHandle}>
      <DialogContent>
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>Contact us</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <form.AppField
              name="message"
              children={(field) => (
                <field.Textarea
                  label={{
                    children: "Message",
                    xstyle: a11yStyles.visuallyHidden,
                  }}
                  textarea={{ rows: 6, placeholder: "Can you help me with..." }}
                />
              )}
            />
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            <form.AppForm>
              <form.SubmitButton variant="primary">Send</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
