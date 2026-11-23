import {
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
} from "@recount/domain/client";
import type { Client } from "@recount/domain/client";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import { defineAction } from "#lib/action.ts";
import type { Action, ActionViewer } from "#lib/action.ts";
import { confirm, navigate, toastExit } from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";

import { createClientDialogHandle } from "./create-client-dialog.tsx";

const notFoundMessages = {
  "client/ClientNotFoundError": "This client no longer exists.",
} as const;

export const createClient = defineAction({
  id: "client.create",
  label: { short: "New client", full: "New client" },
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateClientCommand),
  run: () =>
    Effect.sync(() => {
      createClientDialogHandle.open(null);
    }),
});

const archiveClient = defineAction<Client>({
  id: "client.archive",
  label: { short: "Archive", full: "Archive client" },
  icon: Icons.Archive,
  isAvailable: (client, { self }) =>
    client.archivedAt === null &&
    mayRunCommand(self.role, ArchiveClientCommand),
  run: Effect.fnUntraced(function* (
    client: Client,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        ArchiveClientCommand.make({ input: { id: client.id } }),
      ])
    );

    yield* toastExit(exit, {
      success: "Client archived",
      failure: "Couldn't archive client",
      errorMessages: notFoundMessages,
    });
  }),
});

const unarchiveClient = defineAction<Client>({
  id: "client.unarchive",
  label: { short: "Unarchive", full: "Unarchive client" },
  icon: Icons.Unarchive,
  isAvailable: (client, { self }) =>
    client.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveClientCommand),
  run: Effect.fnUntraced(function* (
    client: Client,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        UnarchiveClientCommand.make({ input: { id: client.id } }),
      ])
    );

    yield* toastExit(exit, {
      success: "Client unarchived",
      failure: "Couldn't unarchive client",
      errorMessages: notFoundMessages,
    });
  }),
});

const deleteClient = defineAction<Client>({
  id: "client.delete",
  label: { short: "Delete", full: "Delete client" },
  icon: Icons.Delete,
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteClientCommand),
  run: Effect.fnUntraced(function* (
    client: Client,
    { workspace }: ActionViewer
  ) {
    const isConfirmed = yield* confirm({
      title: `Delete ${client.name}`,
      description: "Deleted clients are permanently lost.",
      confirmLabel: "Delete client",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        DeleteClientCommand.make({ input: { id: client.id } }),
      ])
    );

    yield* toastExit(exit, {
      failure: "Couldn't delete client",
      errorMessages: {
        ...notFoundMessages,
        "client/ClientInUseError":
          "This client has projects. Archive it instead.",
      },
    });

    if (Exit.isSuccess(exit)) {
      yield* navigate({
        to: "/$workspaceSlug/clients",
        params: { workspaceSlug: workspace.slug },
      });
    }
  }),
});

export const clientActions: ReadonlyArray<Action<Client>> = [
  archiveClient,
  unarchiveClient,
  deleteClient,
];
