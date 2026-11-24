import { ClientRpcs } from "@recount/protocol/rpc/client";
import { Effect } from "effect";

import { ClientQueries } from "#capabilities/client";
import { withWorkspaceExecution } from "#execution";

export const clientRpcHandlersLayer = ClientRpcs.toLayer({
  "client/get": Effect.fn("Rpc.Client.get")(function* (payload) {
    const clientQueries = yield* ClientQueries;

    return yield* clientQueries.getById(payload.id);
  }, withWorkspaceExecution),
  "client/list": Effect.fn("Rpc.Client.list")(function* () {
    const clientQueries = yield* ClientQueries;

    return yield* clientQueries.list;
  }, withWorkspaceExecution),
});
