import type { IntegrationId } from "@recount/kernel";
import { LinearCredentialsValue } from "@recount/modules/integrations";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Exit, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";

import {
  createIntegrationMutation,
  listIntegrationsQuery,
} from "#atoms/integrations.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { deleteIntegrationDialogHandle } from "#features/integration/delete-integration-dialog.tsx";
import { ImportProjectsButton } from "#features/integration/import-projects-button.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#lib/services/runtime.ts";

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

const CreateLinearIntegrationSchema = Schema.Struct({
  apiKey: LinearCredentialsValue.fields.apiKey,
});

function CreateLinearIntegrationForm() {
  const createIntegration = useWorkspaceAtomSet(createIntegrationMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof CreateLinearIntegrationSchema.Encoded = {
    apiKey: "",
  };

  const form = useAppForm({
    formId: "create-linear-integration",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(CreateLinearIntegrationSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(CreateLinearIntegrationSchema)(value)
      );

      const exit = await createIntegration({
        payload: {
          provider: "linear",
          credentials: {
            apiKey: input.apiKey,
          },
        },
      });

      Exit.match(exit, {
        onSuccess: () => {
          console.log("Create integration success");
        },
        onFailure: () => {
          console.error("Create integration failure");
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
            label={{ children: "Api Key" }}
            input={{
              type: "text",
            }}
          />
        )}
      />
      <Button type="submit">Create</Button>
    </Form>
  );
}

const handleOpenDeleteIntegrationDialog = (id: IntegrationId) => {
  deleteIntegrationDialogHandle.openWithPayload(id);
};

function RouteComponent() {
  const integrations = useWorkspaceAtomValue(listIntegrationsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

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
                <CreateLinearIntegrationForm />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection title="Connected integrations">
            {integrations.length === 0 ? (
              <AppEmptyState
                title="No integrations connected"
                description="Connect Linear above to import projects."
              />
            ) : (
              <>
                {integrations.map((integration) => (
                  <SettingsGroup key={integration.id}>
                    <SettingsGroupRow
                      label={
                        integration.provider === "linear"
                          ? "Linear"
                          : integration.provider
                      }
                      description="Import accessible, unarchived projects. Existing imports and local edits are left untouched."
                    >
                      <ImportProjectsButton integrationId={integration.id} />
                      <Button
                        aria-label={`Disconnect ${integration.provider}`}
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
            )}
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
