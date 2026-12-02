import {
  WorkspaceMemberUsername,
  UpdateSelfWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";
import { Schema, Effect } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { signOutSessionAction } from "#features/auth/sign-out-session-action.ts";
import { AvatarUpload } from "#features/settings/avatar-upload.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { leaveWorkspaceAction } from "#features/settings/workspace/leave-workspace-action.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { showExitToast } from "#runtime/ui-services.ts";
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
  const form = useWorkspaceForm({
    formId: "update-workspace-member",
    schema: UpdateWorkspaceMemberForm,
    defaultValues: {
      username: activeWorkspaceMember.username,
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const patch = changedValues(activeWorkspaceMember, value);

      if (Object.keys(patch).length === 0) {
        return;
      }

      const exit = yield* Effect.exit(
        mutateWorkspace(UpdateSelfWorkspaceMemberCommand.make({ patch }))
      );

      yield* showExitToast(exit, {
        success: "Username updated",
        failure: "Couldn't update username",
      });
    }),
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
              onChange={Effect.fnUntraced(function* (avatarFileId) {
                const exit = yield* Effect.exit(
                  mutateWorkspace(
                    UpdateSelfWorkspaceMemberCommand.make({
                      patch: { avatarFileId },
                    })
                  )
                );

                yield* showExitToast(exit, {
                  failure: "Couldn't update avatar",
                });
              })}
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

export function ProfileSettingsPage() {
  const self = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);
  const workspace = useWorkspace();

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
                  subject={workspace}
                  variant="outline"
                />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection title="Session">
            <SettingsGroup>
              <SettingsGroupRow>
                <ActionButton
                  action={signOutSessionAction}
                  subject={undefined}
                  variant="outline"
                />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
