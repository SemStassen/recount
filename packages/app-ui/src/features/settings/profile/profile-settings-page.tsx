import {
  WorkspaceMemberUsername,
  UpdateSelfWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import type { FileId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { revalidateLogic } from "@tanstack/react-form";
import { Cause, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import type { ActiveWorkspaceMemberView } from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { AvatarUpload } from "#features/settings/avatar-upload.tsx";
import {
  RemoveMemberDialog,
  removeMemberDialogHandle,
} from "#features/settings/members/remove-member-dialog.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useSignOut } from "#hooks/use-sign-out.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

export function ProfileSettingsPage() {
  const activeWorkspaceMember = useWorkspaceAtomValue(
    getSelfWorkspaceMemberQuery
  );

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Profile">
          <SettingsSection title="Details">
            {AsyncResult.match(activeWorkspaceMember, {
              onInitial: () => null,
              onSuccess: ({ value }) => (
                <UpdateSelfWorkspaceMemberForm activeWorkspaceMember={value} />
              ),
              onFailure: ({ cause }) => {
                throw Cause.squash(cause);
              },
            })}
          </SettingsSection>
          {AsyncResult.isSuccess(activeWorkspaceMember) && (
            <SettingsSection title="Workspace">
              <SettingsGroup>
                <SettingsGroupRow
                  label="Leave workspace"
                  description="You lose access. Your time entries stay with the workspace."
                >
                  <Button
                    variant="outline"
                    onClick={() => {
                      removeMemberDialogHandle.openWithPayload({
                        workspaceMemberId: activeWorkspaceMember.value.id,
                        username: activeWorkspaceMember.value.username,
                        isSelf: true,
                      });
                    }}
                  >
                    Leave
                  </Button>
                </SettingsGroupRow>
              </SettingsGroup>
              <RemoveMemberDialog />
            </SettingsSection>
          )}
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

const UpdateWorkspaceMemberSchema = Schema.Struct({
  username: WorkspaceMemberUsername,
});

interface UpdateSelfWorkspaceMemberFormProps {
  activeWorkspaceMember: ActiveWorkspaceMemberView;
}

function UpdateSelfWorkspaceMemberForm({
  activeWorkspaceMember,
}: UpdateSelfWorkspaceMemberFormProps) {
  const exitToast = useExitToast();

  const { pushCommands } = usePushCommands();

  const handleAvatarChange = async (avatarFileId: FileId | null) => {
    const exit = await pushCommands([
      UpdateSelfWorkspaceMemberCommand.make({
        input: { patch: { avatarFileId } },
      }),
    ]);

    exitToast(exit, { failure: "Couldn't update avatar" });
  };

  const defaultValues: typeof UpdateWorkspaceMemberSchema.Encoded = {
    username: activeWorkspaceMember.username,
  };

  const form = useAppForm({
    formId: "update-workspace-member",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateWorkspaceMemberSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateWorkspaceMemberSchema)(value)
      );

      const patch = changedValues(activeWorkspaceMember, input);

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

  return (
    <Button
      variant="outline"
      onClick={() => {
        void signOut();
      }}
    >
      Sign out
    </Button>
  );
}
