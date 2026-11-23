import { Workspace, UpdateWorkspaceCommand } from "@recount/domain/workspace";
import { Slug } from "@recount/kernel";
import { DateTime, Schema, Effect } from "effect";

import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { AvatarUpload } from "#features/settings/avatar-upload.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { showExitToast } from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";
import { changedValues } from "#utils/changed-values.ts";

const UpdateWorkspaceForm = Schema.Struct({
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

  const form = useAppForm({
    formId: "update-workspace",
    schema: UpdateWorkspaceForm,
    defaultValues: {
      name: workspace.name,
      slug: workspace.slug,
      timeZone: DateTime.zoneToString(workspace.timeZone),
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      // The slug cannot change yet.
      const { slug: _slug, ...input } = value;

      const patch = changedValues(workspace, input);

      if (Object.keys(patch).length === 0) {
        return;
      }

      const exit = yield* Effect.exit(
        pushCommands([UpdateWorkspaceCommand.make({ input: { patch } })])
      );

      yield* showExitToast(exit, {
        success: "Workspace updated",
        failure: "Couldn't update workspace",
      });
    }),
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
                      onChange={Effect.fnUntraced(function* (logoFileId) {
                        const exit = yield* Effect.exit(
                          pushCommands([
                            UpdateWorkspaceCommand.make({
                              input: { patch: { logoFileId } },
                            }),
                          ])
                        );

                        yield* showExitToast(exit, {
                          failure: "Couldn't update logo",
                        });
                      })}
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
