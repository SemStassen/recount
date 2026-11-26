import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientRepository } from "./client-repository.ts";
import { archiveClient, Client, unarchiveClient } from "./client.ts";
import * as syncCommands from "./sync-commands.ts";

export class ClientOperations extends Context.Service<
  ClientOperations,
  CommandOperations<typeof syncCommands>
>()("@recount/domain/client/ClientOperations") {
  static readonly layer = Layer.effect(
    ClientOperations,
    Effect.gen(function* () {
      const clientRepository = yield* ClientRepository;
      const workspaceActor = yield* WorkspaceActor;

      return ClientOperations.of({
        "client/CreateClient": makeCommandOperation(
          syncCommands.CreateClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId, ...fields }) {
            return yield* clientRepository.insert(
              Client.make({ ...fields, id: clientId })
            );
          })
        ),
        "client/UpdateClient": makeCommandOperation(
          syncCommands.UpdateClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId, patch }) {
            const client = yield* clientRepository.getById(clientId);

            const updated = Client.make({ ...client, ...patch });

            return yield* clientRepository.update(updated);
          })
        ),
        "client/ArchiveClient": makeCommandOperation(
          syncCommands.ArchiveClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId, archivedAt }) {
            const client = yield* clientRepository.getById(clientId);

            const archived = archiveClient(client, archivedAt);

            return yield* clientRepository.update(archived);
          })
        ),
        "client/UnarchiveClient": makeCommandOperation(
          syncCommands.UnarchiveClientCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ clientId }) {
            const client = yield* clientRepository.getById(clientId);

            const unarchived = unarchiveClient(client);

            return yield* clientRepository.update(unarchived);
          })
        ),
        "client/DeleteClient": makeCommandOperation(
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
