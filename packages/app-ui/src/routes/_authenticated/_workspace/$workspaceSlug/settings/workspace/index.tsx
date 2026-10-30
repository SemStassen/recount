import { Workspace, UpdateWorkspaceCommand } from "@recount/domain/workspace";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Schema } from "effect";

import { FieldLayout } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useCommitForm } from "#hooks/use-commit-form.ts";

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
    failureMessages: {
      "workspace/WorkspaceNotFoundError": "This workspace no longer exists.",
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Workspace">
          <SettingsSection title="Details">
            <SettingsGroup>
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
