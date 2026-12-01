import { SupportMessage } from "@recount/domain/support";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  createDialogHandle,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Exit, Schema, Effect } from "effect";

import { sendSupportMessageMutation } from "#atoms/support.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { showExitToast } from "#runtime/action-services.ts";

export const supportDialogHandle = createDialogHandle();

const SupportMessageForm = Schema.Struct({ message: SupportMessage });

export function SupportDialog() {
  const form = useAppForm({
    formId: "support-message",
    schema: SupportMessageForm,
    defaultValues: { message: "" },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const exit = yield* Effect.exit(sendSupportMessageMutation(value));

      yield* showExitToast(exit, {
        success: "Message sent",
        failure: "Couldn't send message",
      });

      if (Exit.isSuccess(exit)) {
        supportDialogHandle.close();
        form.reset();
      }
    }),
  });

  return (
    <Dialog handle={supportDialogHandle}>
      <AppDialogContent>
        <form.AppForm>
          <form.Form>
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
                    textarea={{
                      rows: 6,
                      placeholder: "Can you help me with...",
                    }}
                  />
                )}
              />
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost">Cancel</Button>} />
              <form.SubmitButton variant="primary">Send</form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </AppDialogContent>
    </Dialog>
  );
}
