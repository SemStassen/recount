import { Transaction } from "@recount/kernel";
import type { RepositoryError, TransactionError } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientNotFoundError } from "./client-errors.ts";
import { ClientRepository } from "./client-repository.ts";
import { Client, updateClient } from "./client.ts";
import type {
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

      return ClientCommandHandlers.of({
        create: Effect.fn("ClientCommandHandlers.create")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              return yield* clientRepo.insert(Client.make(command));
            })
          );
        }),
        update: Effect.fn("ClientCommandHandlers.update")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientRepo.findById(command.id).pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(
                        new ClientNotFoundError({ clientId: command.id })
                      ),
                    onSome: Effect.succeed,
                  })
                )
              );

              const updated = updateClient(client, command.patch);

              return yield* clientRepo.update(updated);
            })
          );
        }),
        delete: Effect.fn("ClientCommandHandlers.delete")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* clientRepo.findById(command.id).pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(
                        new ClientNotFoundError({ clientId: command.id })
                      ),
                    onSome: Effect.succeed,
                  })
                )
              );

              yield* clientRepo.delete(client);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
