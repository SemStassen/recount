import { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  createDialogHandle,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@recount/ui/dialog";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { Exit, Schema, Effect } from "effect";

import { sendWorkspaceInvitationMutation } from "#atoms/workspace-invitation.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { showExitToast } from "#runtime/action-services.ts";
import { track } from "#runtime/runtime.ts";

const InviteWorkspaceMemberForm = Schema.Struct({
  email: WorkspaceInvitation.fields.email,
});

const inviteWorkspaceMemberDialogHandle = createDialogHandle();

export function InviteWorkspaceMemberDialog() {
  const toastManager = useToastManager();

  const form = useAppForm({
    formId: "invite-workspace-member",
    schema: InviteWorkspaceMemberForm,
    defaultValues: { email: "" },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const exit = yield* Effect.exit(
        sendWorkspaceInvitationMutation({ email: value.email })
      );

      yield* showExitToast(exit, {
        failure: "Couldn't invite member",
        errorMessages: {
          "rpc/WorkspaceInvitationAlreadyMemberError":
            "This user is already a member of the workspace.",
        },
      });

      if (Exit.isSuccess(exit)) {
        track({ name: "member_invited" });
        inviteWorkspaceMemberDialogHandle.close();
        toastManager.add({
          type: "success",
          title: "Invitation sent",
          description: `An invitation for ${value.email} has been created.`,
        });
      }
    }),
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
      <AppDialogContent>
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
      </AppDialogContent>
    </Dialog>
  );
}
