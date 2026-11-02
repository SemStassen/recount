import { Workspace, UpdateWorkspaceCommand } from "@recount/domain/workspace";
import { Slug } from "@recount/kernel";
import type { FileId } from "@recount/kernel";
import { Form } from "@recount/ui/form";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { FormField, useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { AvatarUpload } from "../-components/avatar-upload.tsx";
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
  const exitToast = useExitToast();

  const pushCommands = usePushCommands();

  const handleLogoChange = async (logoFileId: FileId | null) => {
    const exit = await pushCommands([
      UpdateWorkspaceCommand.make({ input: { patch: { logoFileId } } }),
    ]);

    exitToast(exit, { failure: "Couldn't update logo" });

    if (Exit.isSuccess(exit)) {
      void router.invalidate();
    }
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

      const exit = await pushCommands([
        UpdateWorkspaceCommand.make({
          input: {
            patch: changedValues(workspace, input),
          },
        }),
      ]);

      exitToast(exit, {
        success: "Workspace updated",
        failure: "Couldn't update workspace",
      });

      if (Exit.isSuccess(exit)) {
        void router.invalidate();
      }
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Workspace">
          <SettingsSection title="Details">
            <SettingsGroup>
              <SettingsGroupRow label="Logo">
                <AvatarUpload
                  editTitle="Edit logo"
                  imageUrl={workspace.logoUrl}
                  name={workspace.name}
                  shape="square"
                  onChange={(fileId) => {
                    void handleLogoChange(fileId);
                  }}
                />
              </SettingsGroupRow>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  void form.handleSubmit();
                }}
              >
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
                            disabled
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
