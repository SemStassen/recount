import { makeCommandOperationWithTransaction } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientRepository } from "./client-repository.ts";
import { archiveClient, Client, unarchiveClient } from "./client.ts";
import {
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "./commands.ts";

interface ClientOperationsShape {
  readonly create: CommandOperation<typeof CreateClientCommand, Client>;
  readonly update: CommandOperation<typeof UpdateClientCommand, Client>;
  readonly archive: CommandOperation<typeof ArchiveClientCommand, Client>;
  readonly unarchive: CommandOperation<typeof UnarchiveClientCommand, Client>;
  readonly delete: CommandOperation<typeof DeleteClientCommand, void>;
}

export class ClientOperations extends Context.Service<
  ClientOperations,
  ClientOperationsShape
>()("@recount/domain/client/ClientOperations") {
  static readonly layer = Layer.effect(
    ClientOperations,
    Effect.gen(function* () {
      const clientRepository = yield* ClientRepository;

      return ClientOperations.of({
        create: yield* makeCommandOperationWithTransaction(
          CreateClientCommand,
          Effect.fn("ClientOperations.create")(function* ({ input }) {
            return yield* clientRepository.insert(Client.make(input));
          })
        ),
        update: yield* makeCommandOperationWithTransaction(
          UpdateClientCommand,
          Effect.fn("ClientOperations.update")(function* ({
            input: { id: clientId, patch },
          }) {
            const client = yield* clientRepository.getById(clientId);

            const updated = Client.make({ ...client, ...patch });

            return yield* clientRepository.update(updated);
          })
        ),
        archive: yield* makeCommandOperationWithTransaction(
          ArchiveClientCommand,
          Effect.fn("ClientOperations.archive")(function* ({
            input: { id: clientId, archivedAt },
          }) {
            const client = yield* clientRepository.getById(clientId);

            const archived = archiveClient(client, archivedAt);

            return yield* clientRepository.update(archived);
          })
        ),
        unarchive: yield* makeCommandOperationWithTransaction(
          UnarchiveClientCommand,
          Effect.fn("ClientOperations.unarchive")(function* ({
            input: { id: clientId },
          }) {
            const client = yield* clientRepository.getById(clientId);

            const unarchived = unarchiveClient(client);

            return yield* clientRepository.update(unarchived);
          })
        ),
        delete: yield* makeCommandOperationWithTransaction(
          DeleteClientCommand,
          Effect.fn("ClientOperations.delete")(function* ({
            input: { id: clientId },
          }) {
            const client = yield* clientRepository.getById(clientId);

            return yield* clientRepository.delete(client);
          })
        ),
      });
    })
  );
}
