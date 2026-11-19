import {
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
} from "@recount/domain/client";
import type { Client } from "@recount/domain/client";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Exit } from "effect";

import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

import { createClientDialogHandle } from "./create-client-dialog.tsx";

const notFoundMessages = {
  "client/ClientNotFoundError": "This client no longer exists.",
} as const;

export const createClient = defineAction({
  id: "client.create",
  label: "New client",
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateClientCommand),
  run: () => {
    createClientDialogHandle.open(null);
  },
});

const archiveClient = defineAction<Client>({
  id: "client.archive",
  label: "Archive",
  commandLabel: "Archive client",
  icon: Icons.Archive,
  isAvailable: (client, { self }) =>
    client.archivedAt === null &&
    mayRunCommand(self.role, ArchiveClientCommand),
  run: async (client, { pushCommands, exitToast }) => {
    const exit = await pushCommands([
      ArchiveClientCommand.make({ input: { id: client.id } }),
    ]);

    exitToast(exit, {
      success: "Client archived",
      failure: "Couldn't archive client",
      errorMessages: notFoundMessages,
    });

    return exit;
  },
});

const unarchiveClient = defineAction<Client>({
  id: "client.unarchive",
  label: "Unarchive",
  commandLabel: "Unarchive client",
  icon: Icons.Unarchive,
  isAvailable: (client, { self }) =>
    client.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveClientCommand),
  run: async (client, { pushCommands, exitToast }) => {
    const exit = await pushCommands([
      UnarchiveClientCommand.make({ input: { id: client.id } }),
    ]);

    exitToast(exit, {
      success: "Client unarchived",
      failure: "Couldn't unarchive client",
      errorMessages: notFoundMessages,
    });

    return exit;
  },
});

const deleteClient = defineAction<Client>({
  id: "client.delete",
  label: "Delete",
  commandLabel: "Delete client",
  icon: Icons.Delete,
  hotkey: "Mod+Backspace",
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteClientCommand),
  run: async (client, { confirm, pushCommands, exitToast, navigate }) =>
    await confirm(
      {
        title: `Delete ${client.name}`,
        description: "Deleted clients are permanently lost.",
        confirmLabel: "Delete client",
      },
      async () => {
        const exit = await pushCommands([
          DeleteClientCommand.make({ input: { id: client.id } }),
        ]);

        exitToast(exit, {
          failure: "Couldn't delete client",
          errorMessages: {
            ...notFoundMessages,
            "client/ClientInUseError":
              "This client has clients. Archive it instead.",
          },
        });

        if (Exit.isSuccess(exit)) {
          void navigate({ to: "/$workspaceSlug/clients" });
        }

        return exit;
      }
    ),
});

/** Every action on one Client, in the order surfaces show them. */
export const clientActions: ReadonlyArray<Action<Client>> = [
  archiveClient,
  unarchiveClient,
  deleteClient,
];
