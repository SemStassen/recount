import { ApplyIntegrationImportCommand } from "@recount/domain/import";
import { DisconnectIntegrationCommand } from "@recount/domain/integration";
import type { IntegrationSummary } from "@recount/domain/integration";
import { mayRunCommand, plural } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { track } from "#runtime/runtime.ts";
import { askConfirmation } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const providerLabels = {
  linear: "Linear",
} satisfies Record<IntegrationSummary["provider"], string>;

export const importIntegrationAction = defineAction<IntegrationSummary>({
  id: "integration.import",
  label: { short: "Import projects", full: "Import projects from integration" },
  icon: Icons.Download,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, ApplyIntegrationImportCommand),
  run: (integration) =>
    withExitToast(
      mutateWorkspace(
        ApplyIntegrationImportCommand.make({ integrationId: integration.id })
      ),
      {
        success: ({ imported, skipped }) => {
          const title = plural(imported, {
            one: "Imported 1 project",
            other: `Imported ${imported} projects`,
          });

          if (skipped === 0) {
            return { type: "success", title };
          }

          return {
            type: "success",
            title,
            description: plural(skipped, {
              one: "1 was already imported.",
              other: `${skipped} were already imported.`,
            }),
          };
        },
        failure: "Couldn't import projects",
        errorMessages: {
          "integration/IntegrationNotFoundError":
            "This integration no longer exists.",
          "connector/ProviderCredentialsRejectedError":
            "The provider rejected the saved API key. Disconnect and connect again with a new key.",
        },
      }
    ).pipe(
      Effect.tap(({ imported }) =>
        Effect.sync(() => {
          track({ name: "projects_imported", count: imported });
        })
      )
    ),
});

export const disconnectIntegrationAction = defineAction<IntegrationSummary>({
  id: "integration.disconnect",
  label: { short: "Disconnect", full: "Disconnect integration" },
  icon: Icons.Close,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, DisconnectIntegrationCommand),
  run: Effect.fnUntraced(function* (integration) {
    const isConfirmed = yield* askConfirmation({
      title: `Disconnect ${providerLabels[integration.provider]}`,
      description:
        "Its saved credentials are deleted. Imported projects stay, and connecting again recognizes them.",
      confirmLabel: "Disconnect integration",
    });

    if (!isConfirmed) {
      return;
    }

    yield* withExitToast(
      mutateWorkspace(
        DisconnectIntegrationCommand.make({ integrationId: integration.id })
      ),
      {
        success: "Integration disconnected",
        failure: "Couldn't disconnect integration",
        errorMessages: {
          "integration/IntegrationNotFoundError":
            "This integration no longer exists.",
        },
      }
    );
  }),
});
