import {
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
} from "@recount/domain/client";
import type { Client } from "@recount/domain/client";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import {
  askConfirmation,
  isOnRoute,
  navigateTo,
} from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { createClientDialogHandle } from "./create-client-dialog.tsx";

const notFoundMessages = {
  "client/ClientNotFoundError": "This client no longer exists.",
} as const;

export const createClientAction = defineAction({
  id: "client.create",
  label: "New client",
  icon: Icons.Plus,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, CreateClientCommand),
  run: () =>
    Effect.sync(() => {
      createClientDialogHandle.open(null);
    }),
});

const archiveClientAction = defineAction<Client>({
  id: "client.archive",
  label: { short: "Archive", full: "Archive client" },
  icon: Icons.Archive,
  isAvailable: (client, selfWorkspaceMember) =>
    client.archivedAt === null &&
    mayRunCommand(selfWorkspaceMember.role, ArchiveClientCommand),
  run: (client) =>
    withExitToast(
      mutateWorkspace(ArchiveClientCommand.make({ clientId: client.id })),
      {
        success: "Client archived",
        failure: "Couldn't archive client",
        errorMessages: notFoundMessages,
      }
    ),
});

const unarchiveClientAction = defineAction<Client>({
  id: "client.unarchive",
  label: { short: "Unarchive", full: "Unarchive client" },
  icon: Icons.Unarchive,
  isAvailable: (client, selfWorkspaceMember) =>
    client.archivedAt !== null &&
    mayRunCommand(selfWorkspaceMember.role, UnarchiveClientCommand),
  run: (client) =>
    withExitToast(
      mutateWorkspace(UnarchiveClientCommand.make({ clientId: client.id })),
      {
        success: "Client unarchived",
        failure: "Couldn't unarchive client",
        errorMessages: notFoundMessages,
      }
    ),
});

const deleteClientAction = defineAction<Client>({
  id: "client.delete",
  label: { short: "Delete", full: "Delete client" },
  icon: Icons.Delete,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, DeleteClientCommand),
  run: Effect.fnUntraced(function* (client) {
    const isConfirmed = yield* askConfirmation({
      title: `Delete ${client.name}`,
      description: "Deleted clients are permanently lost.",
      confirmLabel: "Delete client",
    });

    if (!isConfirmed) {
      return;
    }

    yield* withExitToast(
      mutateWorkspace(DeleteClientCommand.make({ clientId: client.id })),
      {
        success: "Client deleted",
        failure: "Couldn't delete client",
        errorMessages: {
          ...notFoundMessages,
          "client/ClientInUseError":
            "This client has projects. Archive it instead.",
        },
      }
    );

    if (
      yield* isOnRoute({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/clients/$clientId",
        params: { clientId: client.id },
      })
    ) {
      yield* navigateTo({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/clients",
        replace: true,
      });
    }
  }),
});

export const clientActions: ReadonlyArray<Action<Client>> = [
  archiveClientAction,
  unarchiveClientAction,
  deleteClientAction,
];
