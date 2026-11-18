import type { IntegrationSummary } from "@recount/protocol/rpc/v1";
import { IntegrationCredentials } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Schema } from "effect";

import {
  connectIntegrationMutation,
  listIntegrationsQuery,
} from "#atoms/integrations.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { IntegrationImportButton } from "#features/settings/integrations/integration-import-button.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

import {
  DisconnectIntegrationDialog,
  disconnectIntegrationDialogHandle,
} from "./disconnect-integration-dialog.tsx";

const providerLabels = {
  linear: "Linear",
} satisfies Record<IntegrationSummary["provider"], string>;

export function IntegrationsSettingsPage() {
  const integrations = useWorkspaceAtomValue(listIntegrationsQuery);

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
              result={integrations}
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
                          <Button
                            aria-label={`Disconnect ${providerLabels[integration.provider]}`}
                            onClick={() => {
                              disconnectIntegrationDialogHandle.openWithPayload(
                                integration.id
                              );
                            }}
                          >
                            <Icons.Close />
                          </Button>
                        </SettingsGroupRow>
                      </SettingsGroup>
                    ))}
                  </>
                )
              }
            </QueryResult>
          </SettingsSection>
          <DisconnectIntegrationDialog />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}

const ConnectIntegrationSchema = IntegrationCredentials.fields.secrets;

interface ConnectIntegrationFormProps {
  provider: IntegrationSummary["provider"];
}

function ConnectIntegrationForm({ provider }: ConnectIntegrationFormProps) {
  const toastManager = useToastManager();

  const connectIntegration = useWorkspaceAtomSet(connectIntegrationMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof ConnectIntegrationSchema.Encoded = {
    apiKey: "",
  };

  const form = useAppForm({
    formId: `create-${provider}-integration`,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ConnectIntegrationSchema),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(ConnectIntegrationSchema)(value)
      );

      const exit = await connectIntegration({
        credentials: { provider, secrets },
      });

      Exit.match(exit, {
        onSuccess: () => {
          toastManager.add({
            type: "success",
            title: `${providerLabels[provider]} connected`,
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: `Couldn't connect ${providerLabels[provider]}`,
            description: failureMessage(cause),
          });
        },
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
