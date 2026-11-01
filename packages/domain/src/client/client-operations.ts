import type { CommandRejection } from "@recount/kernel";
import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientRepository } from "./client-repository.ts";
import { archiveClient, Client, unarchiveClient } from "./client.ts";
import type {
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "./commands.ts";

interface ClientOperationsShape {
  readonly create: (command: CreateClientCommand) => Effect.Effect<Client>;
  readonly update: (
    command: UpdateClientCommand
  ) => Effect.Effect<Client, CommandRejection<typeof UpdateClientCommand>>;
  readonly archive: (
    command: ArchiveClientCommand
  ) => Effect.Effect<Client, CommandRejection<typeof ArchiveClientCommand>>;
  readonly unarchive: (
    command: UnarchiveClientCommand
  ) => Effect.Effect<Client, CommandRejection<typeof UnarchiveClientCommand>>;
  readonly delete: (
    command: DeleteClientCommand
  ) => Effect.Effect<void, CommandRejection<typeof DeleteClientCommand>>;
}

export class ClientOperations extends Context.Service<
  ClientOperations,
  ClientOperationsShape
>()("@recount/client/ClientOperations") {
  static readonly layer = Layer.effect(
    ClientOperations,
    Effect.gen(function* () {
      const clientRepository = yield* ClientRepository;
      const transaction = yield* Transaction;

      return ClientOperations.of({
        create: Effect.fn("ClientOperations.create")(function* ({ input }) {
          return yield* transaction.run(
            clientRepository.insert(Client.make(input))
          );
        }),
        update: Effect.fn("ClientOperations.update")(function* ({
          input: { id: clientId, patch },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientRepository.getById(clientId);

              const updated = Client.make({ ...client, ...patch });

              return yield* clientRepository.update(updated);
            })
          );
        }),
        archive: Effect.fn("ClientOperations.archive")(function* ({
          input: { id: clientId, archivedAt },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientRepository.getById(clientId);

              const archived = archiveClient(client, archivedAt);

              return yield* clientRepository.update(archived);
            })
          );
        }),
        unarchive: Effect.fn("ClientOperations.unarchive")(function* ({
          input: { id: clientId },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientRepository.getById(clientId);

              const unarchived = unarchiveClient(client);

              return yield* clientRepository.update(unarchived);
            })
          );
        }),
        delete: Effect.fn("ClientOperations.delete")(function* ({
          input: { id: clientId },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientRepository.getById(clientId);

              yield* clientRepository.delete(client);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
