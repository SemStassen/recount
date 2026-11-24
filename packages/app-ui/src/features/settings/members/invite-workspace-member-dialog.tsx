import {
  SendWorkspaceInvitationCommand,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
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
  DialogTrigger,
} from "@recount/ui/dialog";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Schema } from "effect";

import { sendWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/use-workspace-atom.ts";
import { appRuntime, track } from "#runtime/runtime.ts";

const InviteWorkspaceMemberForm = Schema.Struct({
  email: WorkspaceInvitation.fields.email,
});

const inviteWorkspaceMemberDialogHandle = createDialogHandle();

export function InviteWorkspaceMemberDialog() {
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const sendInvitation = useWorkspaceAtomSet(sendWorkspaceInvitationMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof InviteWorkspaceMemberForm.Encoded = { email: "" };

  const form = useAppForm({
    formId: "invite-workspace-member",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(InviteWorkspaceMemberForm),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(InviteWorkspaceMemberForm)(value)
      );

      const exit = await sendInvitation(
        SendWorkspaceInvitationCommand.make(input)
      );

      exitToast(exit, {
        failure: "Couldn't invite member",
        errorMessages: {
          "workspace-invitation/WorkspaceInvitationAlreadyMemberError":
            "This user is already a member of the workspace.",
        },
      });

      if (Exit.isSuccess(exit)) {
        track({ name: "member_invited" });
        inviteWorkspaceMemberDialogHandle.close();
        toastManager.add({
          type: "success",
          title: "Invitation sent",
          description: `An invitation for ${input.email} has been created.`,
        });
      }
    },
  });

  return (
    <Dialog handle={inviteWorkspaceMemberDialogHandle}>
      <DialogTrigger
        render={
          <Button variant="primary">
            <Icons.Plus />
            Invite member
          </Button>
        }
      />
      <DialogContent>
        <form.AppForm>
          <form.Form>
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
              <form.SubmitButton variant="primary">
                Send invitation
              </form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
