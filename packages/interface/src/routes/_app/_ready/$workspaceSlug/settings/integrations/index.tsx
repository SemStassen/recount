import type { IntegrationId } from "@recount/kernel";
import { LinearCredentialsValue } from "@recount/modules/integrations";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Exit, Schema } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import {
  createIntegrationMutation,
  listIntegrationsQuery,
} from "#atoms/integrations.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#atoms/workspace-scope.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPageBreadcrumbs,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { deleteIntegrationDialogHandle } from "#features/integration/delete-integration-dialog.tsx";
import { appRuntime } from "#lib/services/runtime.ts";

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/settings/integrations/"
)({
  component: RouteComponent,
});

const CreateLinearIntegrationSchema = Schema.Struct({
  apiKey: LinearCredentialsValue.fields.apiKey,
});

function CreateLinearIntegration() {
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
    <li>
      <span>Linear</span>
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
    </li>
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
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppPageBreadcrumbs>
            <span aria-current="page">Integrations</span>
          </AppPageBreadcrumbs>
        </AppPageHeaderStart>
      </AppPageHeader>
      <AppPageContent size="container">
        <ul>
          <CreateLinearIntegration />
        </ul>
        {integrations.length === 0 ? (
          <AppEmptyState
            title="No integrations connected"
            description="Connect Linear above to associate tracked work with issues."
          />
        ) : (
          <ul>
            {integrations.map((integration) => (
              <li key={integration.id}>
                {integration.provider}
                <Button
                  onClick={() => {
                    handleOpenDeleteIntegrationDialog(integration.id);
                  }}
                >
                  <Icons.Close />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </AppPageContent>
    </AppPage>
  );
}
