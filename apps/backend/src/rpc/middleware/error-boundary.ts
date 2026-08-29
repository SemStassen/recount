import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

const logRpcFailure = (error: unknown) =>
  Effect.logError("RPC failure", { error });

/** Logs RPC failures and prevents defect details crossing the RPC boundary. */
export const ErrorBoundaryRpcMiddlewareLayer = Layer.succeed(
  RpcErrorBoundaryMiddleware,
  RpcErrorBoundaryMiddleware.of((effect) =>
    effect.pipe(
      Effect.tapError(logRpcFailure),
      Effect.tapDefect((defect) =>
        Effect.logError("Unhandled RPC defect", { defect })
      ),
      Effect.catchDefect(() =>
        Effect.fail(new HttpApiError.InternalServerError())
      )
    )
  )
);
