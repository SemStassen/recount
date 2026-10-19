import { WorkspaceMember } from "@recount/domain/workspace-member";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Cause, Effect, Exit, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";

import {
  getSelfWorkspaceMemberQuery,
  updateSelfWorkspaceMemberMutation,
} from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { appRuntime } from "#runtime/runtime.ts";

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
  const navigate = Route.useNavigate();
  const toastManager = useToastManager();

  const signOut = async () => {
    const exit = await appRuntime.runPromiseExit(
      Effect.gen(function* () {
        const auth = yield* BetterAuthClient;
        yield* auth.use(async (client) => await client.signOut());
      })
    );

    Exit.match(exit, {
      onSuccess: () => {
        void navigate({ to: "/login", reloadDocument: true });
      },
      onFailure: () => {
        toastManager.add({ type: "error", title: "Couldn't sign out" });
      },
    });
  };

  return (
    <Button variant="outline" onClick={signOut}>
      Sign out
    </Button>
  );
}

function UpdateWorkspaceMemberForm({ member }: { member: WorkspaceMember }) {
  const toastManager = useToastManager();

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

      const payload = changedValues(member, input);

      const exit = await updateMember({ payload });

      Exit.match(exit, {
        onSuccess: () => {
          toastManager.add({ type: "success", title: "Username updated" });
        },
        onFailure: () => {
          toastManager.add({
            type: "error",
            title: "Couldn't update username",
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
          <Button type="submit">Save</Button>
        </SettingsGroupRow>
      </Form>
    </SettingsGroup>
  );
}
