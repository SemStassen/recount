import { Workspace } from "@recount/domain/workspace";
import { Slug } from "@recount/kernel";
import type { AvatarImage } from "@recount/protocol/rpc/v1";
import { Form } from "@recount/ui/form";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import {
  setWorkspaceAvatarMutation,
  updateWorkspaceMutation,
} from "#atoms/workspaces.ts";
import { FormField, useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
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
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/workspace/"
)({
  component: RouteComponent,
});

const UpdateWorkspaceSchema = Schema.Struct({
  name: Workspace.fields.name,
  slug: Slug,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  const router = useRouter();
  const toastManager = useToastManager();

  const updateWorkspace = useWorkspaceAtomSet(updateWorkspaceMutation, {
    mode: "promiseExit",
  });

  const setAvatarResult = useWorkspaceAtomValue(setWorkspaceAvatarMutation);

  const setAvatar = useWorkspaceAtomSet(setWorkspaceAvatarMutation, {
    mode: "promiseExit",
  });

  const handleAvatarChange = async (image: AvatarImage | null) => {
    const exit = await setAvatar({ image });

    Exit.match(exit, {
      onSuccess: () => {
        void router.invalidate();
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't update logo",
          description: failureMessage(cause, {
            "rpc/v1/WorkspaceNotFoundError": "This workspace no longer exists.",
          }),
        });
      },
    });
  };

  const defaultValues: typeof UpdateWorkspaceSchema.Encoded = {
    name: workspace.name,
    slug: workspace.slug,
  };

  const form = useAppForm({
    formId: "update-workspace",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateWorkspaceSchema),
    },
    onSubmit: async ({ value }) => {
      // The slug cannot change yet.
      const { slug: _slug, ...input } = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateWorkspaceSchema)(value)
      );

      const exit = await updateWorkspace(changedValues(workspace, input));

      Exit.match(exit, {
        onSuccess: () => {
          void router.invalidate();

          toastManager.add({
            type: "success",
            title: "Workspace updated",
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't update workspace",
            description: failureMessage(cause, {
              "rpc/v1/WorkspaceNotFoundError":
                "This workspace no longer exists.",
            }),
          });
        },
      });
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Workspace">
          <SettingsSection title="Details">
            <SettingsGroup>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  void form.handleSubmit();
                }}
              >
                <AvatarSetting
                  label="Logo"
                  avatarKey={workspace.avatarKey}
                  name={workspace.name}
                  shape="square"
                  isSaving={setAvatarResult.waiting}
                  onChange={(image) => {
                    void handleAvatarChange(image);
                  }}
                />
                <SettingsGroupRow>
                  <form.AppField
                    name="name"
                    children={(field) => (
                      <field.Input
                        layout="horizontal"
                        label={{ children: "Name" }}
                        input={{
                          type: "text",
                        }}
                      />
                    )}
                  />
                </SettingsGroupRow>
                <SettingsGroupRow>
                  <form.AppField
                    name="slug"
                    children={(field) => (
                      <FormField
                        layout="horizontal"
                        label={{
                          children: "Slug",
                        }}
                      >
                        <InputGroup>
                          <InputGroupAddon>
                            <InputGroupText>recount.dev/</InputGroupText>
                          </InputGroupAddon>
                          <InputGroupInput
                            disabled={true}
                            name={field.name}
                            value={field.state.value}
                            onChange={(e) => {
                              field.handleChange(e.target.value);
                            }}
                            onBlur={field.handleBlur}
                          />
                        </InputGroup>
                      </FormField>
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
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
