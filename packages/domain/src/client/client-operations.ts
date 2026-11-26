import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type { WorkspaceSyncOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientRepository } from "./client-repository.ts";
import { archiveClient, Client, unarchiveClient } from "./client.ts";
import * as syncCommands from "./sync-commands.ts";

export class ClientOperations extends Context.Service<
  ClientOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/client/ClientOperations") {
  static readonly layer = Layer.effect(
    ClientOperations,
    Effect.gen(function* () {
      const clientRepository = yield* ClientRepository;
      const workspaceActor = yield* WorkspaceActor;

      return ClientOperations.of({
        "client/CreateClient": makeWorkspaceSyncOperation(
          syncCommands.CreateClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId, ...fields }) {
            return yield* clientRepository.insert(
              Client.make({ ...fields, id: clientId })
            );
          })
        ),
        "client/UpdateClient": makeWorkspaceSyncOperation(
          syncCommands.UpdateClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId, patch }) {
            const client = yield* clientRepository.getById(clientId);

            const updated = Client.make({ ...client, ...patch });

            return yield* clientRepository.update(updated);
          })
        ),
        "client/ArchiveClient": makeWorkspaceSyncOperation(
          syncCommands.ArchiveClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId, archivedAt }) {
            const client = yield* clientRepository.getById(clientId);

            const archived = archiveClient(client, archivedAt);

            return yield* clientRepository.update(archived);
          })
        ),
        "client/UnarchiveClient": makeWorkspaceSyncOperation(
          syncCommands.UnarchiveClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId }) {
            const client = yield* clientRepository.getById(clientId);

            const unarchived = unarchiveClient(client);

            return yield* clientRepository.update(unarchived);
          })
        ),
        "client/DeleteClient": makeWorkspaceSyncOperation(
          syncCommands.DeleteClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId }) {
            const client = yield* clientRepository.getById(clientId);

            return yield* clientRepository.delete(client);
          })
        ),
      });
    })
  );
}
