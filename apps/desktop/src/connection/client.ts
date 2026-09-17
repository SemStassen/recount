import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";
import { HttpClient, HttpClientRequest } from "effect/unstable/http";
import { RpcClient, RpcSerialization } from "effect/unstable/rpc";
import type { Rpc, RpcGroup, RpcClientError } from "effect/unstable/rpc";

import { readDescriptor } from "./discovery.ts";
import { TrackerRpcs } from "./protocol.ts";

export class TrackerTransportError extends Schema.TaggedError<TrackerTransportError>()(
  "desktop/TrackerTransportError",
  { cause: Schema.Unknown }
) {}

type TrackerProcedures = RpcGroup.Rpcs<typeof TrackerRpcs>;

export type TrackerConnectionShape = {
  readonly [R in TrackerProcedures as R["_tag"]]: (
    payload: Rpc.PayloadConstructor<R>
  ) => Effect.Effect<Rpc.Success<R>, Rpc.Error<R> | TrackerTransportError>;
};

export class TrackerConnection extends Context.Service<
  TrackerConnection,
  TrackerConnectionShape
>()("@recount/desktop/TrackerConnection") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      TrackerConnection,
      Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const descriptorPath = path.join(dataDirectory, "tracker.json");

        // Resolve discovery for each call so an existing dashboard survives tracker restarts.
        const withClient = <A, E>(
          use: (
            rpc: RpcClient.RpcClient<
              TrackerProcedures,
              RpcClientError.RpcClientError
            >
          ) => Effect.Effect<A, E | RpcClientError.RpcClientError>
        ) =>
          Effect.gen(function* () {
            const descriptor = yield* readDescriptor(
              fileSystem,
              descriptorPath
            ).pipe(
              Effect.mapError((cause) => new TrackerTransportError({ cause }))
            );

            const protocol = RpcClient.layerProtocolHttp({
              url: `http://${descriptor.host}:${descriptor.port}/rpc`,
              transformClient: (http) =>
                HttpClient.mapRequest(http, (request) =>
                  request.pipe(
                    HttpClientRequest.setUrl(
                      `http://${descriptor.host}:${descriptor.port}/rpc`
                    ),
                    HttpClientRequest.bearerToken(descriptor.token)
                  )
                ),
            }).pipe(
              Layer.provide(RpcSerialization.layerJson),
              Layer.provide(
                Layer.succeed(
                  HttpClient.HttpClient,
                  HttpClient.filterStatusOk(client)
                )
              )
            );

            return yield* RpcClient.make(TrackerRpcs).pipe(
              Effect.flatMap(use),
              Effect.provide(protocol),
              Effect.scoped
            );
          }).pipe(
            Effect.timeout("15 seconds"),
            Effect.catchTag(["RpcClientError", "TimeoutError"], (cause) =>
              Effect.fail(new TrackerTransportError({ cause }))
            )
          );

        return TrackerConnection.of({
          getStatus: () => withClient((rpc) => rpc.getStatus()),
          setCapturePreference: (payload) =>
            withClient((rpc) => rpc.setCapturePreference(payload)),
          syncSession: (payload) =>
            withClient((rpc) => rpc.syncSession(payload)),
          retryCapture: () => withClient((rpc) => rpc.retryCapture()),
          getActivitySummary: (payload) =>
            withClient((rpc) => rpc.getActivitySummary(payload)),
          shutdown: () => withClient((rpc) => rpc.shutdown()),
        });
      })
    );
}
