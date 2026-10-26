import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogCreateHandle,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Form } from "@recount/ui/form";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Schema } from "effect";

import { sendContactMessageMutation } from "#atoms/contact.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";

const contactSchema = Schema.Struct({ message: Schema.NonEmptyString });

export const contactDialogHandle = DialogCreateHandle();

export function ContactDialog() {
  const toastManager = useToastManager();

  const sendContactMessage = useWorkspaceAtomSet(sendContactMessageMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof contactSchema.Encoded = { message: "" };

  const form = useAppForm({
    formId: "contact",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(contactSchema),
    },
    onSubmit: async ({ value }) => {
      const exit = await sendContactMessage(value);

      Exit.match(exit, {
        onSuccess: () => {
          contactDialogHandle.close();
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
    <Dialog handle={contactDialogHandle}>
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
