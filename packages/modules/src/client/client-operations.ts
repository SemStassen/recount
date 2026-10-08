import { Transaction } from "@recount/kernel";
import type {
  ClientId,
  RepositoryError,
  TransactionError,
} from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { ClientNotFoundError } from "./client-errors.ts";
import { ClientRepository } from "./client-repository.ts";
import { archiveClient, unarchiveClient, updateClient } from "./client.ts";
import type { Client, ClientPatch } from "./client.ts";

interface ClientOperationsShape {
  readonly create: (
    client: Client
  ) => Effect.Effect<Client, RepositoryError.Unexpected | TransactionError>;
  readonly update: (
    clientId: ClientId,
    patch: ClientPatch
  ) => Effect.Effect<
    Client,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly archive: (
    clientId: ClientId
  ) => Effect.Effect<
    Client,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly unarchive: (
    clientId: ClientId
  ) => Effect.Effect<
    Client,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly delete: (
    clientId: ClientId
  ) => Effect.Effect<
    void,
    ClientNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
}

export class ClientOperations extends Context.Service<
  ClientOperations,
  ClientOperationsShape
>()("@recount/client/ClientOperations") {
  static readonly layer = Layer.effect(
    ClientOperations,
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

      return ClientOperations.of({
        create: Effect.fn("ClientOperations.create")(function* (client) {
          return yield* transaction.run(clientRepo.insert(client));
        }),
        update: Effect.fn("ClientOperations.update")(
          function* (clientId, patch) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const client = yield* requireClient(clientId);

                const updated = updateClient(client, patch);

                return yield* clientRepo.update(updated);
              })
            );
          }
        ),
        archive: Effect.fn("ClientOperations.archive")(function* (clientId) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* requireClient(clientId);

              const archived = archiveClient(client, yield* DateTime.now);

              return yield* clientRepo.update(archived);
            })
          );
        }),
        unarchive: Effect.fn("ClientOperations.unarchive")(
          function* (clientId) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const client = yield* requireClient(clientId);

                const unarchived = unarchiveClient(client);

                return yield* clientRepo.update(unarchived);
              })
            );
          }
        ),
        delete: Effect.fn("ClientOperations.delete")(function* (clientId) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const client = yield* requireClient(clientId);

              yield* clientRepo.delete(client);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
