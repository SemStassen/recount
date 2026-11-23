import type { IntegrationSummary } from "@recount/protocol/rpc";
import { IntegrationCredentials } from "@recount/protocol/rpc";
import { Effect } from "effect";

import {
  connectIntegrationMutation,
  listIntegrationsQuery,
} from "#atoms/integration.ts";
import { ActionButton } from "#components/action-button.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { showExitToast } from "#runtime/action-services.ts";

import {
  disconnectIntegrationAction,
  importIntegrationAction,
  providerLabels,
} from "./integration-actions.ts";

const ConnectIntegrationSecretsForm = IntegrationCredentials.fields.secrets;

interface ConnectIntegrationFormProps {
  provider: IntegrationSummary["provider"];
}

function ConnectIntegrationForm({ provider }: ConnectIntegrationFormProps) {
  const form = useAppForm({
    formId: `create-${provider}-integration`,
    schema: ConnectIntegrationSecretsForm,
    defaultValues: {
      apiKey: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value: secrets }) {
      const exit = yield* Effect.exit(
        connectIntegrationMutation({
          credentials: { provider, secrets },
        })
      );

      yield* showExitToast(exit, {
        success: `${providerLabels[provider]} connected`,
        failure: `Couldn't connect ${providerLabels[provider]}`,
      });
    }),
  });

  return (
    <form.AppForm>
      <form.Form>
        <form.AppField
          name="apiKey"
          children={(field) => (
            <field.Input
              label={{ children: "API key" }}
              input={{ type: "password", autoComplete: "off" }}
            />
          )}
        />
        <form.SubmitButton>Create</form.SubmitButton>
      </form.Form>
    </form.AppForm>
  );
}

export function IntegrationsSettingsPage() {
  const workspaceId = useWorkspaceId();

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Integrations">
          <SettingsSection title="Connect an integration">
            <SettingsGroup>
              <SettingsGroupRow
                label="Linear"
                description="Connect Linear, then import its projects as editable copies."
              >
                <ConnectIntegrationForm provider="linear" />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection title="Connected integrations">
            <QueryResult
              query={listIntegrationsQuery(workspaceId)}
              failureTitle="Couldn't load integrations"
            >
              {(loaded) =>
                loaded.length === 0 ? (
                  <AppEmptyState
                    title="No integrations connected"
                    description="Connect an integration above to import projects."
                  />
                ) : (
                  <>
                    {loaded.map((integration) => (
                      <SettingsGroup key={integration.id}>
                        <SettingsGroupRow
                          label={providerLabels[integration.provider]}
                          description="Import accessible, unarchived projects. Existing imports and local edits are left untouched."
                        >
                          <ActionButton
                            action={importIntegrationAction}
                            subject={integration}
                          />
                          <ActionButton
                            action={disconnectIntegrationAction}
                            subject={integration}
                            variant="outline"
                          />
                        </SettingsGroupRow>
                      </SettingsGroup>
                    ))}
                  </>
                )
              }
            </QueryResult>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
