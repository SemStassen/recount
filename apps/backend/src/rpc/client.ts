import {
  ArchiveClientCommand,
  UnarchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UpdateClientCommand,
  ClientCommandHandlers,
  ClientName,
  ClientPatch,
} from "@recount/modules/client";
import { ClientRpcs } from "@recount/protocol/rpc/v1";
import { ClientNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ClientQueries } from "@recount/runtime-server/modules/client";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const ClientsRpcHandlersLayer = ClientRpcs.toLayer(
  Effect.succeed({
    "v1/client/create": withWorkspaceExecution(
      Effect.fn("Rpc.Client.create")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ClientCommandHandlers;

            const command = yield* CreateClientCommand.makeEffect({
              ...payload,
              name: yield* Schema.decodeEffect(ClientName)(payload.name),
            });

            return yield* commandHandlers.create(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/client/update": withWorkspaceExecution(
      Effect.fn("Rpc.Client.update")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ClientCommandHandlers;

            const command = yield* UpdateClientCommand.makeEffect({
              ...payload,
              patch: yield* Schema.decodeEffect(ClientPatch)(payload.patch),
            });

            return yield* commandHandlers.update(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
          "client/ClientNotFoundError": () =>
            Effect.fail(new ClientNotFoundError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/client/archive": withWorkspaceExecution(
      Effect.fn("Rpc.Client.archive")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ClientCommandHandlers;
            const command = yield* ArchiveClientCommand.makeEffect(payload);

            return yield* commandHandlers.archive(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "client/ClientNotFoundError": () =>
            Effect.fail(new ClientNotFoundError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/client/unarchive": withWorkspaceExecution(
      Effect.fn("Rpc.Client.unarchive")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ClientCommandHandlers;
            const command = yield* UnarchiveClientCommand.makeEffect(payload);

            return yield* commandHandlers.unarchive(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "client/ClientNotFoundError": () =>
            Effect.fail(new ClientNotFoundError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/client/delete": withWorkspaceExecution(
      Effect.fn("Rpc.Client.delete")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ClientCommandHandlers;
            const command = yield* DeleteClientCommand.makeEffect(payload);

            return yield* commandHandlers.delete(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "client/ClientNotFoundError": () =>
            Effect.fail(new ClientNotFoundError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/client/get": withWorkspaceExecution(
      Effect.fn("Rpc.Client.get")(
        (payload) =>
          Effect.gen(function* () {
            const queries = yield* ClientQueries;

            return yield* queries.get(payload.id);
          }),
        Effect.catchTags({
          "client/ClientNotFoundError": () =>
            Effect.fail(new ClientNotFoundError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/client/list": withWorkspaceExecution(
      Effect.fn("Rpc.Client.list")(
        () =>
          Effect.gen(function* () {
            const queries = yield* ClientQueries;

            return yield* queries.list();
          }),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
  })
);
