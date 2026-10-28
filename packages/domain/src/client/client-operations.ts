import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { ClientInUseError, ClientNotFoundError } from "./client-errors.ts";
import { ClientLookupRepository } from "./client-lookup-repository.ts";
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
  ) => Effect.Effect<Client, ClientNotFoundError>;
  readonly archive: (
    command: ArchiveClientCommand
  ) => Effect.Effect<Client, ClientNotFoundError>;
  readonly unarchive: (
    command: UnarchiveClientCommand
  ) => Effect.Effect<Client, ClientNotFoundError>;
  readonly delete: (
    command: DeleteClientCommand
  ) => Effect.Effect<void, ClientInUseError | ClientNotFoundError>;
}

export class ClientOperations extends Context.Service<
  ClientOperations,
  ClientOperationsShape
>()("@recount/client/ClientOperations") {
  static readonly layer = Layer.effect(
    ClientOperations,
    Effect.gen(function* () {
      const clientRepository = yield* ClientRepository;
      const clientLookup = yield* ClientLookupRepository;
      const transaction = yield* Transaction;

      return ClientOperations.of({
        create: Effect.fn("ClientOperations.create")(function* (command) {
          return yield* transaction.run(
            clientRepository.insert(Client.make(command))
          );
        }),
        update: Effect.fn("ClientOperations.update")(function* ({
          id: clientId,
          patch,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientLookup.getById(clientId);

              const updated = Client.make({ ...client, ...patch });

              return yield* clientRepository.update(updated);
            })
          );
        }),
        archive: Effect.fn("ClientOperations.archive")(function* ({
          id: clientId,
          archivedAt,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientLookup.getById(clientId);

              const archived = archiveClient(client, archivedAt);

              return yield* clientRepository.update(archived);
            })
          );
        }),
        unarchive: Effect.fn("ClientOperations.unarchive")(function* ({
          id: clientId,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientLookup.getById(clientId);

              const unarchived = unarchiveClient(client);

              return yield* clientRepository.update(unarchived);
            })
          );
        }),
        delete: Effect.fn("ClientOperations.delete")(function* ({
          id: clientId,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientLookup.getById(clientId);

              yield* clientRepository.delete(client);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
