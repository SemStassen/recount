import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Logger, Schema } from "effect";
import { Headers } from "effect/http";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcMessage } from "effect/rpc";
import { describe, expect, it } from "vite-plus/test";

import { ErrorBoundaryRpcMiddlewareLayer } from "./error-boundary.ts";

const options = {
  client: new Rpc.ServerClient(1),
  requestId: RpcMessage.RequestId(1),
  rpc: Rpc.make("test", { success: Schema.Void }),
  payload: undefined,
  headers: Headers.empty,
};

describe("RPC error boundary", () => {
  it("reports the original defect and exposes only an internal server error", async () => {
    const defect = new Error("private database failure");
    const messages: Array<unknown> = [];

    const logger = Logger.make(({ message }) => {
      messages.push(message);
    });

    const error = await Effect.runPromise(
      Effect.gen(function* () {
        const middleware = yield* RpcErrorBoundaryMiddleware;

        return yield* middleware(Effect.die(defect), options).pipe(Effect.flip);
      }).pipe(
        Effect.scoped,
        Effect.provide([
          ErrorBoundaryRpcMiddlewareLayer,
          Logger.layer([logger], { mergeWithExisting: false }),
        ])
      )
    );

    expect(error).toBeInstanceOf(HttpApiError.InternalServerError);
    expect(JSON.stringify(error)).not.toContain(defect.message);
    expect(messages).toContainEqual(["RPC request failed", defect]);
  });
});
