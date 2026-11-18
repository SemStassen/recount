import { Workspace, UpdateWorkspaceCommand } from "@recount/domain/workspace";
import { Slug } from "@recount/kernel";
import type { FileId } from "@recount/kernel";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Schema } from "effect";

import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { AvatarUpload } from "#features/settings/avatar-upload.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspace } from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

const UpdateWorkspaceSchema = Schema.Struct({
  name: Workspace.fields.name,
  slug: Slug,
  timeZone: Schema.TimeZoneNamedFromString,
});

const timeZoneItems = Intl.supportedValuesOf("timeZone").map((timeZone) => ({
  value: timeZone,
  label: timeZone.replaceAll("_", " "),
}));

export function WorkspaceSettingsPage() {
  const workspace = useWorkspace();
  const exitToast = useExitToast();

  const { pushCommands } = usePushCommands();

  const handleLogoChange = async (logoFileId: FileId | null) => {
    const exit = await pushCommands([
      UpdateWorkspaceCommand.make({ input: { patch: { logoFileId } } }),
    ]);

    exitToast(exit, { failure: "Couldn't update logo" });
  };

  const defaultValues: typeof UpdateWorkspaceSchema.Encoded = {
    name: workspace.name,
    slug: workspace.slug,
    timeZone: DateTime.zoneToString(workspace.timeZone),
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

      const patch = changedValues(workspace, input);

      if (Object.keys(patch).length === 0) {
        return;
      }

      const exit = await pushCommands([
        UpdateWorkspaceCommand.make({ input: { patch } }),
      ]);

      exitToast(exit, {
        success: "Workspace updated",
        failure: "Couldn't update workspace",
      });
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Workspace">
          <SettingsSection title="Details">
            <form.AppForm>
              <form.Form>
                <SettingsGroup>
                  <SettingsGroupRow label="Logo">
                    <AvatarUpload
                      imageUrl={workspace.logoUrl}
                      name={workspace.name}
                      shape="square"
                      onChange={(fileId) => {
                        void handleLogoChange(fileId);
                      }}
                    />
                  </SettingsGroupRow>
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
                        <field.InputGroup
                          layout="horizontal"
                          label={{ children: "Slug" }}
                          prefix="recount.dev/"
                          input={{ disabled: true }}
                        />
                      )}
                    />
                  </SettingsGroupRow>
                  <SettingsGroupRow>
                    <form.AppField
                      name="timeZone"
                      children={(field) => (
                        <field.Combobox
                          layout="horizontal"
                          label={{ children: "Time zone" }}
                          combobox={{ items: timeZoneItems }}
                          description={{
                            children:
                              "Spend and reports count days and months in this zone, the same for everyone.",
                          }}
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
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
