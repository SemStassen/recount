import {
  SendSupportMessageCommand,
  SupportMessage,
} from "@recount/domain/support";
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
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Schema } from "effect";

import { sendSupportMessageMutation } from "#atoms/support.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/use-workspace-atom.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const supportDialogHandle = createDialogHandle();

const SupportMessageForm = Schema.Struct({ message: SupportMessage });

export function SupportDialog() {
  const exitToast = useExitToast();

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
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(SupportMessageForm)(value)
      );

      const exit = await sendSupportMessage(
        SendSupportMessageCommand.make(input)
      );

      exitToast(exit, {
        success: "Message sent",
        failure: "Couldn't send message",
      });

      if (Exit.isSuccess(exit)) {
        supportDialogHandle.close();
        form.reset();
      }
    },
  });

  return (
    <Dialog handle={supportDialogHandle}>
      <DialogContent>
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
      </DialogContent>
    </Dialog>
  );
}
