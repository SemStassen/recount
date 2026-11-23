import {
  WorkspaceMemberUsername,
  UpdateSelfWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import type { FileId } from "@recount/kernel";
import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc";
import { Button } from "@recount/ui/button";
import { Schema } from "effect";
import { useTransition } from "react";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { ActionButton } from "#components/action-button.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { PendingLabel } from "#components/pending-label.tsx";
import { AvatarUpload } from "#features/settings/avatar-upload.tsx";
import { leaveWorkspaceAction } from "#features/settings/members/member-actions.ts";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useSignOut } from "#hooks/use-sign-out.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";
import { changedValues } from "#utils/changed-values.ts";

const UpdateWorkspaceMemberForm = Schema.Struct({
  username: WorkspaceMemberUsername,
});

interface UpdateSelfWorkspaceMemberFormProps {
  activeWorkspaceMember: ActiveWorkspaceMemberView;
}

function UpdateSelfWorkspaceMemberForm({
  activeWorkspaceMember,
}: UpdateSelfWorkspaceMemberFormProps) {
  const exitToast = useExitToast();

  const pushCommands = usePushCommands();

  const handleAvatarChange = async (avatarFileId: FileId | null) => {
    const exit = await pushCommands([
      UpdateSelfWorkspaceMemberCommand.make({
        input: { patch: { avatarFileId } },
      }),
    ]);

    exitToast(exit, { failure: "Couldn't update avatar" });
  };

  const form = useAppForm({
    formId: "update-workspace-member",
    schema: UpdateWorkspaceMemberForm,
    defaultValues: {
      username: activeWorkspaceMember.username,
    },
    onSubmit: async ({ value }) => {
      const patch = changedValues(activeWorkspaceMember, value);

      if (Object.keys(patch).length === 0) {
        return;
      }

      const exit = await pushCommands([
        UpdateSelfWorkspaceMemberCommand.make({ input: { patch } }),
      ]);

      exitToast(exit, {
        success: "Username updated",
        failure: "Couldn't update username",
      });
    },
  });

  return (
    <form.AppForm>
      <form.Form>
        <SettingsGroup>
          <SettingsGroupRow label="Avatar">
            <AvatarUpload
              imageUrl={activeWorkspaceMember.avatarUrl}
              name={activeWorkspaceMember.username}
              shape="circle"
              onChange={(fileId) => {
                void handleAvatarChange(fileId);
              }}
            />
          </SettingsGroupRow>
          <SettingsGroupRow>
            <form.AppField
              name="username"
              children={(field) => (
                <field.Input
                  layout="horizontal"
                  label={{ children: "Username" }}
                  input={{ type: "text", autoComplete: "nickname" }}
                />
              )}
            />
          </SettingsGroupRow>
          <SettingsGroupRow>
            <form.SubmitButton>Save</form.SubmitButton>
          </SettingsGroupRow>
        </SettingsGroup>
      </form.Form>
    </form.AppForm>
  );
}

function SignOutButton() {
  const signOut = useSignOut();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      aria-busy={isPending}
      onClick={() => {
        if (!isPending) {
          startTransition(signOut);
        }
      }}
    >
      <PendingLabel isPending={isPending}>Sign out</PendingLabel>
    </Button>
  );
}

export function ProfileSettingsPage() {
  const self = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Profile">
          <SettingsSection title="Details">
            <UpdateSelfWorkspaceMemberForm activeWorkspaceMember={self} />
          </SettingsSection>
          <SettingsSection title="Workspace">
            <SettingsGroup>
              <SettingsGroupRow
                label="Leave workspace"
                description="You lose access. Your time entries stay with the workspace."
              >
                <ActionButton
                  action={leaveWorkspaceAction}
                  subject={self}
                  variant="outline"
                />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection title="Session">
            <SettingsGroup>
              <SettingsGroupRow>
                <SignOutButton />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
