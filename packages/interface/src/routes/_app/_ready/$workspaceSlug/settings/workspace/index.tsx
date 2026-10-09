import { Workspace } from "@recount/modules/workspace";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Exit, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import {
  listWorkspacesQuery,
  updateWorkspaceMutation,
} from "#atoms/workspaces.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#lib/services/runtime.ts";

import { SettingsContent } from "../-components/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "../-components/settings-group.tsx";
import { SettingsSection } from "../-components/settings-section.tsx";

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/settings/workspace/"
)({
  component: RouteComponent,
});

const UpdateWorkspaceSchema = Schema.Struct({
  name: Workspace.fields.name,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  const router = useRouter();
  const toastManager = useToastManager();

  const updateWorkspace = useWorkspaceAtomSet(updateWorkspaceMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof UpdateWorkspaceSchema.Encoded = {
    name: workspace.name,
  };

  const form = useAppForm({
    formId: "update-workspace",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateWorkspaceSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateWorkspaceSchema)(value)
      );

      const exit = await updateWorkspace({
        payload: input,
      });

      await Exit.match(exit, {
        onSuccess: async () => {
          try {
            appAtomRegistry.refresh(listWorkspacesQuery);
            await appRuntime.runPromise(
              AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery, {
                suspendOnWaiting: true,
              })
            );
            await router.invalidate();

            toastManager.add({
              type: "success",
              title: "Workspace updated",
            });
          } catch {
            toastManager.add({
              type: "error",
              title: "Workspace saved, but couldn't refresh",
              description: "Reload the page to see the updated name.",
            });
          }
        },
        onFailure: () => {
          toastManager.add({
            type: "error",
            title: "Couldn't update workspace",
          });
        },
      });
    },
  });

  return (
    <AppPage>
      <AppPageContent size="container">
        <SettingsContent title="Workspace">
          <SettingsSection title="Details">
            <SettingsGroup>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  void form.handleSubmit();
                }}
              >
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
                  <Button type="submit">Save</Button>
                </SettingsGroupRow>
              </Form>
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
