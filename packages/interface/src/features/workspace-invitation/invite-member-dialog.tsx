import { WorkspaceInvitation } from "@recount/modules/workspace-invitation";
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
  DialogTrigger,
} from "@recount/ui/dialog";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { Cause, Exit, Option, Predicate, Schema } from "effect";

import { inviteWorkspaceMemberMutation } from "#atoms/workspace-invitations.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#lib/services/runtime.ts";

const inviteMemberSchema = Schema.Struct({
  email: WorkspaceInvitation.fields.email,
});

const inviteMemberDialogHandle = DialogCreateHandle();

export function InviteMemberDialog() {
  const toastManager = useToastManager();

  const inviteMember = useWorkspaceAtomSet(inviteWorkspaceMemberMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof inviteMemberSchema.Encoded = { email: "" };

  const form = useAppForm({
    formId: "invite-workspace-member",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(inviteMemberSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(inviteMemberSchema)(value)
      );

      const exit = await inviteMember({ payload: input });

      Exit.match(exit, {
        onSuccess: () => {
          inviteMemberDialogHandle.close();
          toastManager.add({
            type: "success",
            title: "Invitation created",
            description: `An invitation for ${input.email} has been created.`,
          });
        },
        onFailure: (cause) => {
          const error = Cause.findErrorOption(cause);
          toastManager.add({
            type: "error",
            title: "Couldn't invite member",
            description:
              Option.isSome(error) &&
              Predicate.isTagged(
                error.value,
                "rpc/v1/WorkspaceInvitationAlreadyMemberError"
              )
                ? "This user is already a member of the workspace."
                : "Please try again.",
          });
        },
      });
    },
  });

  return (
    <Dialog handle={inviteMemberDialogHandle}>
      <DialogTrigger
        render={
          <Button variant="primary">
            <Icons.Plus />
            Invite member
          </Button>
        }
      />
      <DialogContent>
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>Invite member</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <form.AppField
              name="email"
              children={(field) => (
                <field.Input
                  label={{ children: "Email address" }}
                  input={{
                    type: "email",
                    autoComplete: "email",
                    placeholder: "name@example.com",
                  }}
                />
              )}
            />
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            <form.AppForm>
              <form.SubmitButton variant="primary">
                Send invitation
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
