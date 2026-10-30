import { Workspace, UpdateWorkspaceCommand } from "@recount/domain/workspace";
import type { FileId } from "@recount/kernel";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import { useToastManager } from "@recount/ui/toast";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { FieldLayout } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useCommitForm } from "#hooks/use-commit-form.ts";
import { usePushCommand } from "#hooks/use-push-command.ts";
import { failureMessage } from "#lib/failure-message.ts";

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

const WorkspaceFields = Schema.Struct({
  name: Workspace.fields.name,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  const router = useRouter();

  const toastManager = useToastManager();
  const pushCommand = usePushCommand();

  const handleLogoChange = async (logoFileId: FileId | null) => {
    const exit = await pushCommand(
      UpdateWorkspaceCommand.make({ input: { patch: { logoFileId } } })
    );

    Exit.match(exit, {
      onSuccess: () => {
        void router.invalidate();
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't update logo",
          description: failureMessage(cause, {}),
        });
      },
    });
  };

  const form = useCommitForm({
    formId: "update-workspace",
    schema: WorkspaceFields,
    value: workspace,
    toCommand: (patch) => UpdateWorkspaceCommand.make({ input: { patch } }),
    // The Workspace is route context, so the router loads it again.
    onCommitted: () => {
      void router.invalidate();
    },
    failureTitle: "Couldn't update workspace",
    failureMessages: {},
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Workspace">
          <SettingsSection title="Details">
            <SettingsGroup>
              <AvatarSetting
                label="Logo"
                imageUrl={workspace.logoUrl}
                name={workspace.name}
                shape="square"
                onChange={handleLogoChange}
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
                {/* The slug cannot change yet. */}
                <FieldLayout layout="horizontal" label={{ children: "Slug" }}>
                  <InputGroup>
                    <InputGroupAddon>
                      <InputGroupText>recount.dev/</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput disabled={true} value={workspace.slug} />
                  </InputGroup>
                </FieldLayout>
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
