import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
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
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;

      return ClientOperations.of({
        create: makeCommandOperation(
          CreateClientCommand,
          workspaceActor,
          Effect.fn("ClientOperations.create")(function* ({ input }) {
            return yield* clientRepository.insert(Client.make(input));
          }, transaction.run)
        ),
        update: makeCommandOperation(
          UpdateClientCommand,
          workspaceActor,
          Effect.fn("ClientOperations.update")(function* ({
            input: { id: clientId, patch },
          }) {
            const client = yield* clientRepository.getById(clientId);

            const updated = Client.make({ ...client, ...patch });

            return yield* clientRepository.update(updated);
          }, transaction.run)
        ),
        archive: makeCommandOperation(
          ArchiveClientCommand,
          workspaceActor,
          Effect.fn("ClientOperations.archive")(function* ({
            input: { id: clientId, archivedAt },
          }) {
            const client = yield* clientRepository.getById(clientId);

            const archived = archiveClient(client, archivedAt);

            return yield* clientRepository.update(archived);
          }, transaction.run)
        ),
        unarchive: makeCommandOperation(
          UnarchiveClientCommand,
          workspaceActor,
          Effect.fn("ClientOperations.unarchive")(function* ({
            input: { id: clientId },
          }) {
            const client = yield* clientRepository.getById(clientId);

            const unarchived = unarchiveClient(client);

            return yield* clientRepository.update(unarchived);
          }, transaction.run)
        ),
        delete: makeCommandOperation(
          DeleteClientCommand,
          workspaceActor,
          Effect.fn("ClientOperations.delete")(function* ({
            input: { id: clientId },
          }) {
            const client = yield* clientRepository.getById(clientId);

            return yield* clientRepository.delete(client);
          }, transaction.run)
        ),
      });
    })
  );
}
