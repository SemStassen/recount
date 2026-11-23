import { hasPermission, plural } from "@recount/kernel";
import type { IntegrationSummary } from "@recount/protocol/rpc";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import { applyIntegrationImportMutation } from "#atoms/import.ts";
import { disconnectIntegrationMutation } from "#atoms/integration.ts";
import { defineAction } from "#lib/action.ts";
import {
  askConfirmation,
  showExitToast,
  Toasts,
} from "#runtime/action-services.ts";
import { track } from "#runtime/runtime.ts";

export const providerLabels = {
  linear: "Linear",
} satisfies Record<IntegrationSummary["provider"], string>;

export const importIntegrationAction = defineAction<IntegrationSummary>({
  id: "integration.import",
  label: { short: "Import projects", full: "Import projects from integration" },
  icon: Icons.Download,
  isAvailable: (_, { self }) =>
    hasPermission(self.role, "manageImports") &&
    hasPermission(self.role, "manageProjects"),
  run: Effect.fnUntraced(function* (integration) {
    const exit = yield* Effect.exit(
      applyIntegrationImportMutation({ id: integration.id })
    );

    yield* showExitToast(exit, {
      failure: "Couldn't import projects",
      errorMessages: {
        "rpc/IntegrationNotFoundError": "This integration no longer exists.",
      },
    });

    if (Exit.isFailure(exit)) {
      return;
    }

    const { imported, skipped } = exit.value;
    const toasts = yield* Toasts;

    track({ name: "projects_imported", count: imported });

    const title = plural(imported, {
      one: "Imported 1 project",
      other: `Imported ${imported} projects`,
    });

    if (skipped === 0) {
      yield* toasts.add({ type: "success", title });

      return;
    }

    yield* toasts.add({
      type: "success",
      title,
      description: plural(skipped, {
        one: "1 was already imported.",
        other: `${skipped} were already imported.`,
      }),
    });
  }),
});

export const disconnectIntegrationAction = defineAction<IntegrationSummary>({
  id: "integration.disconnect",
  label: { short: "Disconnect", full: "Disconnect integration" },
  icon: Icons.Close,
  isAvailable: (_, { self }) => hasPermission(self.role, "manageIntegrations"),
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

    const exit = yield* Effect.exit(
      disconnectIntegrationMutation({ id: integration.id })
    );

    yield* showExitToast(exit, {
      failure: "Couldn't disconnect integration",
      errorMessages: {
        "rpc/IntegrationNotFoundError": "This integration no longer exists.",
      },
    });
  }),
});
