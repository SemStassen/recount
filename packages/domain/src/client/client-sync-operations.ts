import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { WorkspaceSyncOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientRepository } from "./client-repository.ts";
import { archiveClient, Client, unarchiveClient } from "./client.ts";
import * as syncCommands from "./sync-commands.ts";

export class ClientSyncOperations extends Context.Service<
  ClientSyncOperations,
  WorkspaceSyncOperationsOf<typeof syncCommands>
>()("@recount/domain/client/ClientSyncOperations") {
  static readonly layer = Layer.effect(
    ClientSyncOperations,
    Effect.gen(function* () {
      const clientRepository = yield* ClientRepository;

      return ClientSyncOperations.of({
        "client/CreateClient": yield* makeWorkspaceSyncOperation(
          syncCommands.CreateClientCommand,
          function* ({ clientId, ...fields }) {
            return yield* clientRepository.insert(
              Client.make({ ...fields, id: clientId })
            );
          }
        ),
        "client/UpdateClient": yield* makeWorkspaceSyncOperation(
          syncCommands.UpdateClientCommand,
          function* ({ clientId, patch }) {
            const client = yield* clientRepository.getById(clientId);

            const updated = Client.make({ ...client, ...patch });

            return yield* clientRepository.update(updated);
          }
        ),
        "client/ArchiveClient": yield* makeWorkspaceSyncOperation(
          syncCommands.ArchiveClientCommand,
          function* ({ clientId, archivedAt }) {
            const client = yield* clientRepository.getById(clientId);

            const archived = archiveClient(client, archivedAt);

            return yield* clientRepository.update(archived);
          }
        ),
        "client/UnarchiveClient": yield* makeWorkspaceSyncOperation(
          syncCommands.UnarchiveClientCommand,
          function* ({ clientId }) {
            const client = yield* clientRepository.getById(clientId);

            const unarchived = unarchiveClient(client);

            return yield* clientRepository.update(unarchived);
          }
        ),
        "client/DeleteClient": yield* makeWorkspaceSyncOperation(
          syncCommands.DeleteClientCommand,
          function* ({ clientId }) {
            const client = yield* clientRepository.getById(clientId);

            return yield* clientRepository.delete(client);
          }
        ),
      });
    })
  );
}
