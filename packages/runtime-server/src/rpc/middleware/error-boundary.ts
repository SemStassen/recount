import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/middleware";
import { Cause, Effect, Layer } from "effect";
import { HttpApiError } from "effect/http-api";

export const errorBoundaryRpcMiddlewareLayer = Layer.succeed(
  RpcErrorBoundaryMiddleware,
  RpcErrorBoundaryMiddleware.of((effect) =>
    effect.pipe(
      Effect.catchCauseIf(Cause.hasDies, (cause) =>
        Effect.gen(function* () {
          yield* Effect.logError("RPC request failed", cause);

          return yield* new HttpApiError.InternalServerError();
        })
      )
    )
  )
);
