import { useAtomValue, useAtomSet } from "@effect/atom-react";
import type { IntegrationId, WorkspaceId } from "@recount/kernel";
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
} from "#/atoms/integration-atoms.ts";
import { AppEmptyState } from "#/components/app-empty-state.tsx";
import { AppPage } from "#/components/app-page.tsx";
import { deleteIntegrationDialogHandle } from "#/features/integration/delete-integration-dialog.tsx";
import { useAppForm } from "#/forms/app-form.tsx";
import { appRuntime } from "#/lib/services/runtime.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/integrations/"
)({
  component: RouteComponent,
});

const CreateLinearIntegrationSchema = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});

function CreateLinearIntegration({
  workspaceId,
}: {
  workspaceId: WorkspaceId;
}) {
  const rpc = workspaceRpc(workspaceId);

  const createIntegration = useAtomSet(createIntegrationMutation, {
    mode: "promiseExit",
  });

  const form = useAppForm({
    formId: "create-linear-integration",
    defaultValues: {
      apiKey: "",
    },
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
        headers: rpc.headers,
        reactivityKeys: rpc.reactivityKeys([]),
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
  const { workspace } = Route.useRouteContext();

  const integrations = useAtomValue(listIntegrationsQuery(workspace.id)).pipe(
    AsyncResult.getOrElse(() => [])
  );

  return (
    <AppPage
      title="Integrations"
      description="Connect services that help Recount associate tracked work with issues."
    >
      <ul>
        <CreateLinearIntegration workspaceId={workspace.id} />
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
    </AppPage>
  );
}
