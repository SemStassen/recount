import {
  WorkspaceMember,
  UpdateSelfWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import type { FileId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Cause, Exit, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { usePushCommand } from "#hooks/use-push-command.ts";
import { useSignOut } from "#hooks/use-sign-out.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AvatarSetting } from "../-components/avatar-setting.tsx";
import { SettingsContent } from "../-components/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "../-components/settings-group.tsx";
import { SettingsSection } from "../-components/settings-section.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/profile/"
)({ component: RouteComponent });

const UpdateWorkspaceMemberSchema = Schema.Struct({
  username: WorkspaceMember.fields.username,
});

function RouteComponent() {
  const member = useWorkspaceAtomValue(getSelfWorkspaceMemberQuery);

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Profile">
          <SettingsSection title="Details">
            {AsyncResult.match(member, {
              onInitial: () => null,
              onSuccess: ({ value }) => (
                <UpdateWorkspaceMemberForm member={value} />
              ),
              onFailure: ({ cause }) => {
                throw Cause.squash(cause);
              },
            })}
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

interface UpdateWorkspaceMemberFormProps {
  member: WorkspaceMemberView;
}

function UpdateWorkspaceMemberForm({ member }: UpdateWorkspaceMemberFormProps) {
  const toastManager = useToastManager();

  const pushCommand = usePushCommand();

  const handleAvatarChange = async (avatarFileId: FileId | null) => {
    const exit = await pushCommand(
      UpdateSelfWorkspaceMemberCommand.make({
        input: { patch: { avatarFileId } },
      })
    );

    if (Exit.isFailure(exit)) {
      toastManager.add({
        type: "error",
        title: "Couldn't update avatar",
        description: failureMessage(exit.cause, {}),
      });
    }
  };

  const defaultValues: typeof UpdateWorkspaceMemberSchema.Encoded = {
    username: member.username,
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

      const exit = await pushCommand(
        UpdateSelfWorkspaceMemberCommand.make({
          input: {
            patch: changedValues(member, input),
          },
        })
      );

      Exit.match(exit, {
        onSuccess: () => {
          toastManager.add({ type: "success", title: "Username updated" });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't update username",
            description: failureMessage(cause, {}),
          });
        },
      });
    },
  });

  return (
    <SettingsGroup>
      <Form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <AvatarSetting
          label="Avatar"
          imageUrl={member.avatarUrl}
          name={member.username}
          shape="circle"
          onChange={handleAvatarChange}
        />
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
          <form.AppForm>
            <form.SubmitButton>Save</form.SubmitButton>
          </form.AppForm>
        </SettingsGroupRow>
      </Form>
    </SettingsGroup>
  );
}
