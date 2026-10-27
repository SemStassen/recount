import {
  ArchiveClientCommand,
  UnarchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UpdateClientCommand,
  Client,
  ClientOperations,
  ClientName,
  ClientPatch,
} from "@recount/domain/client";
import { ClientRpcs } from "@recount/protocol/rpc/v1";
import {
  ClientInUseError,
  ClientNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { ClientQueries } from "@recount/runtime-server/client";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const ClientRpcHandlersLayer = ClientRpcs.toLayer({
  "v1/client/create": withWorkspaceExecution(
    Effect.fn("Rpc.Client.create")(
      function* (payload) {
        const clientOperations = yield* ClientOperations;

        const command = yield* CreateClientCommand.makeEffect({
          ...payload,
          name: yield* Schema.decodeEffect(ClientName)(payload.name),
        });

        return yield* clientOperations.create(Client.make(command));
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
      })
    )
  ),
  "v1/client/update": withWorkspaceExecution(
    Effect.fn("Rpc.Client.update")(
      function* (payload) {
        const clientOperations = yield* ClientOperations;

        const command = yield* UpdateClientCommand.makeEffect({
          ...payload,
          patch: yield* Schema.decodeEffect(ClientPatch)(payload.patch),
        });

        return yield* clientOperations.update(command.id, command.patch);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "client/ClientNotFoundError": () =>
          Effect.fail(new ClientNotFoundError()),
      })
    )
  ),
  "v1/client/archive": withWorkspaceExecution(
    Effect.fn("Rpc.Client.archive")(
      function* (payload) {
        const clientOperations = yield* ClientOperations;
        const command = yield* ArchiveClientCommand.makeEffect(payload);

        return yield* clientOperations.archive(command.id, command.archivedAt);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "client/ClientNotFoundError": () =>
          Effect.fail(new ClientNotFoundError()),
      })
    )
  ),
  "v1/client/unarchive": withWorkspaceExecution(
    Effect.fn("Rpc.Client.unarchive")(
      function* (payload) {
        const clientOperations = yield* ClientOperations;
        const command = yield* UnarchiveClientCommand.makeEffect(payload);

        return yield* clientOperations.unarchive(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "client/ClientNotFoundError": () =>
          Effect.fail(new ClientNotFoundError()),
      })
    )
  ),
  "v1/client/delete": withWorkspaceExecution(
    Effect.fn("Rpc.Client.delete")(
      function* (payload) {
        const clientOperations = yield* ClientOperations;
        const command = yield* DeleteClientCommand.makeEffect(payload);

        return yield* clientOperations.delete(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "client/ClientInUseError": () => Effect.fail(new ClientInUseError()),
        "client/ClientNotFoundError": () =>
          Effect.fail(new ClientNotFoundError()),
      })
    )
  ),
  "v1/client/get": withWorkspaceExecution(
    Effect.fn("Rpc.Client.get")(
      function* (payload) {
        const clientQueries = yield* ClientQueries;

        return yield* clientQueries.getById(payload.id);
      },
      Effect.catchTags({
        "client/ClientNotFoundError": () =>
          Effect.fail(new ClientNotFoundError()),
      })
    )
  ),
  "v1/client/list": withWorkspaceExecution(
    Effect.fn("Rpc.Client.list")(function* () {
      const clientQueries = yield* ClientQueries;

      return yield* clientQueries.list;
    })
  ),
});
