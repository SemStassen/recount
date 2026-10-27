import { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import type { IntegrationProvider } from "@recount/domain/integrations";
import type { IntegrationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import {
  createIntegrationMutation,
  listIntegrationsQuery,
} from "#atoms/integrations.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { deleteIntegrationDialogHandle } from "#features/integration/delete-integration-dialog.tsx";
import { ImportProjectsButton } from "#features/integration/import-projects-button.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { SettingsContent } from "../-components/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "../-components/settings-group.tsx";
import { SettingsSection } from "../-components/settings-section.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/integrations/"
)({
  component: RouteComponent,
});

const providerLabels = {
  linear: "Linear",
  float: "Float",
} satisfies Record<IntegrationProvider, string>;

const CreateIntegrationSchema = Schema.Struct({
  apiKey: ApiKeyCredentialsValue.fields.apiKey,
});

function CreateIntegrationForm({
  provider,
}: {
  provider: IntegrationProvider;
}) {
  const toastManager = useToastManager();

  const createIntegration = useWorkspaceAtomSet(createIntegrationMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof CreateIntegrationSchema.Encoded = {
    apiKey: "",
  };

  const form = useAppForm({
    formId: `create-${provider}-integration`,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(CreateIntegrationSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(CreateIntegrationSchema)(value)
      );

      const exit = await createIntegration({
        provider,
        credentials: {
          apiKey: input.apiKey,
        },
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
            description: failureMessage(cause, {}),
          });
        },
      });
    },
  });

  return (
    <Form
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField
        name="apiKey"
        children={(field) => (
          <field.Input
            label={{ children: "API key" }}
            input={{
              type: "text",
            }}
          />
        )}
      />
      <form.AppForm>
        <form.SubmitButton>Create</form.SubmitButton>
      </form.AppForm>
    </Form>
  );
}

const handleOpenDeleteIntegrationDialog = (id: IntegrationId) => {
  deleteIntegrationDialogHandle.openWithPayload(id);
};

function RouteComponent() {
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
                <CreateIntegrationForm provider="linear" />
              </SettingsGroupRow>
              <SettingsGroupRow
                label="Float"
                description="Connect Float, then import its projects and clients."
              >
                <CreateIntegrationForm provider="float" />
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
                          <ImportProjectsButton
                            integrationId={integration.id}
                          />
                          <Button
                            aria-label={`Disconnect ${providerLabels[integration.provider]}`}
                            onClick={() => {
                              handleOpenDeleteIntegrationDialog(integration.id);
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
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
