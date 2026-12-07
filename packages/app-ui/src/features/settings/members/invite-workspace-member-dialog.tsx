import {
  SendWorkspaceInvitationCommand,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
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
import { Effect, Schema } from "effect";

import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { useIsMounted } from "#hooks/use-is-mounted.ts";
import { trackEvent } from "#runtime/analytics.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const InviteWorkspaceMemberForm = Schema.Struct({
  email: WorkspaceInvitation.fields.email,
});

const inviteWorkspaceMemberDialogHandle = createDialogHandle();

function InviteWorkspaceMemberDialogForm() {
  const isMounted = useIsMounted();

  const form = useWorkspaceForm({
    formId: "invite-workspace-member",
    schema: InviteWorkspaceMemberForm,
    defaultValues: { email: "" },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      yield* withExitToast(
        mutateWorkspace(SendWorkspaceInvitationCommand.make(value)),
        {
          success: () => ({
            type: "success",
            title: "Invitation sent",
            description: `An invitation for ${value.email} has been created.`,
          }),
          failure: "Couldn't invite member",
          errorMessages: {
            "workspace-invitation/WorkspaceInvitationAlreadyMemberError":
              "This user is already a member of the workspace.",
          },
        }
      );

      yield* trackEvent({ name: "member_invited" });

      if (isMounted()) {
        inviteWorkspaceMemberDialogHandle.close();
      }
    }),
  });

  return (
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
  );
}

export function InviteWorkspaceMemberDialog() {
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
        <InviteWorkspaceMemberDialogForm />
      </AppDialogContent>
    </Dialog>
  );
}
