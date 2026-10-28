import { WorkspaceMember } from "@recount/domain/workspace-member";
import type { AvatarImage } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Cause, Exit, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";

import {
  getSelfWorkspaceMemberQuery,
  setSelfWorkspaceMemberAvatarMutation,
  updateSelfWorkspaceMemberMutation,
} from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useSignOut } from "#hooks/use-sign-out.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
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

function UpdateWorkspaceMemberForm({ member }: { member: WorkspaceMember }) {
  const toastManager = useToastManager();

  const setAvatarResult = useWorkspaceAtomValue(
    setSelfWorkspaceMemberAvatarMutation
  );

  const setAvatar = useWorkspaceAtomSet(setSelfWorkspaceMemberAvatarMutation, {
    mode: "promiseExit",
  });

  const handleAvatarChange = async (image: AvatarImage | null) => {
    const exit = await setAvatar({ image });

    if (Exit.isFailure(exit)) {
      toastManager.add({
        type: "error",
        title: "Couldn't update avatar",
        description: failureMessage(exit.cause, {}),
      });
    }
  };

  const updateMember = useWorkspaceAtomSet(updateSelfWorkspaceMemberMutation, {
    mode: "promiseExit",
  });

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

      const exit = await updateMember(changedValues(member, input));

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
          avatarKey={member.avatarKey}
          name={member.username}
          shape="circle"
          isSaving={setAvatarResult.waiting}
          onChange={(image) => {
            void handleAvatarChange(image);
          }}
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
