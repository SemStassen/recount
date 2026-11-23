import type { IntegrationSummary } from "@recount/protocol/rpc";
import { IntegrationCredentials } from "@recount/protocol/rpc";
import { revalidateLogic } from "@tanstack/react-form";
import { Schema } from "effect";

import {
  connectIntegrationMutation,
  listIntegrationsQuery,
} from "#atoms/integration.ts";
import { ActionButton } from "#components/action-button.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { decodeForm, useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { IntegrationImportButton } from "#features/settings/integrations/integration-import-button.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunWorkspaceEffect } from "#hooks/use-run-workspace-effect.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";

import {
  disconnectIntegrationAction,
  providerLabels,
} from "./integration-actions.ts";

const ConnectIntegrationSecretsForm = IntegrationCredentials.fields.secrets;

interface ConnectIntegrationFormProps {
  provider: IntegrationSummary["provider"];
}

function ConnectIntegrationForm({ provider }: ConnectIntegrationFormProps) {
  const runWorkspaceEffect = useRunWorkspaceEffect();
  const exitToast = useExitToast();

  const defaultValues: typeof ConnectIntegrationSecretsForm.Encoded = {
    apiKey: "",
  };

  const form = useAppForm({
    formId: `create-${provider}-integration`,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ConnectIntegrationSecretsForm),
    },
    onSubmit: async ({ value }) => {
      const secrets = decodeForm(ConnectIntegrationSecretsForm, value);

      const exit = await runWorkspaceEffect(
        connectIntegrationMutation({
          credentials: { provider, secrets },
        })
      );

      exitToast(exit, {
        success: `${providerLabels[provider]} connected`,
        failure: `Couldn't connect ${providerLabels[provider]}`,
      });
    },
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
                          <IntegrationImportButton
                            integrationId={integration.id}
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
