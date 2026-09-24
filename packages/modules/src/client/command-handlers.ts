import { Transaction } from "@recount/kernel";
import type { RepositoryError, TransactionError } from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { ClientNotFoundError } from "./client-errors.ts";
import { ClientRepository } from "./client-repository.ts";
import {
  Client,
  archiveClient,
  unarchiveClient,
  updateClient,
} from "./client.ts";
import type {
  ArchiveClientCommand,
  UnarchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UpdateClientCommand,
} from "./commands.ts";

interface ClientCommandHandlersShape {
  readonly create: (
    command: CreateClientCommand
  ) => Effect.Effect<Client, RepositoryError.Unexpected | TransactionError>;
  readonly update: (
    command: UpdateClientCommand
  ) => Effect.Effect<
    Client,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly archive: (
    command: ArchiveClientCommand
  ) => Effect.Effect<
    Client,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly unarchive: (
    command: UnarchiveClientCommand
  ) => Effect.Effect<
    Client,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly delete: (
    command: DeleteClientCommand
  ) => Effect.Effect<
    void,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
}

export class ClientCommandHandlers extends Context.Service<
  ClientCommandHandlers,
  ClientCommandHandlersShape
>()("@recount/client/ClientCommandHandlers") {
  static readonly layer = Layer.effect(
    ClientCommandHandlers,
    Effect.gen(function* () {
      const clientRepo = yield* ClientRepository;
      const transaction = yield* Transaction;

      const requireClient = (id: Client["id"]) =>
        clientRepo.findById(id).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () =>
                Effect.fail(new ClientNotFoundError({ clientId: id })),
              onSome: Effect.succeed,
            })
          )
        );

      return ClientCommandHandlers.of({
        create: Effect.fn("ClientCommandHandlers.create")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              return yield* clientRepo.insert(
                Client.make({ ...command, archivedAt: null })
              );
            })
          );
        }),
        update: Effect.fn("ClientCommandHandlers.update")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* requireClient(command.id);

              const updated = updateClient(client, command.patch);

              return yield* clientRepo.update(updated);
            })
          );
        }),
        archive: Effect.fn("ClientCommandHandlers.archive")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const client = yield* requireClient(command.id);

                const archived = archiveClient(client, yield* DateTime.now);

                return yield* clientRepo.update(archived);
              })
            );
          }
        ),
        unarchive: Effect.fn("ClientCommandHandlers.unarchive")(
          function* (command) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const client = yield* requireClient(command.id);

                const unarchived = unarchiveClient(client);

                return yield* clientRepo.update(unarchived);
              })
            );
          }
        ),
        delete: Effect.fn("ClientCommandHandlers.delete")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* requireClient(command.id);

              yield* clientRepo.delete(client);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
