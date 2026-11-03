import { describe, expect, it } from "@effect/vitest";
import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Logger, Schema } from "effect";
import { Headers } from "effect/http";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcMessage } from "effect/rpc";

import { errorBoundaryRpcMiddlewareLayer } from "./error-boundary.ts";

const options = {
  client: new Rpc.ServerClient(1),
  requestId: RpcMessage.RequestId(1),
  rpc: Rpc.make("v1/test/echo", { success: Schema.Void }),
  payload: undefined,
  headers: Headers.empty,
};

describe("RPC error boundary", () => {
  it.effect(
    "reports the original defect and exposes only an internal server error",
    () => {
      const defect = new Error("private database failure");
      const messages: Array<unknown> = [];

      const logger = Logger.make(({ message }) => {
        messages.push(message);
      });

      return Effect.gen(function* () {
        const rpcErrorBoundaryMiddleware = yield* RpcErrorBoundaryMiddleware;

        const error = yield* rpcErrorBoundaryMiddleware(
          Effect.die(defect),
          options
        ).pipe(Effect.flip);

        expect(error).toBeInstanceOf(HttpApiError.InternalServerError);
        expect(JSON.stringify(error)).not.toContain(defect.message);
        expect(messages).toContainEqual(["RPC request failed", defect]);
      }).pipe(
        Effect.provide([
          errorBoundaryRpcMiddlewareLayer,
          Logger.layer([logger], { mergeWithExisting: false }),
        ])
      );
    }
  );
});
