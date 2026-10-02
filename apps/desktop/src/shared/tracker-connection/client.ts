import { Context, Effect, FileSystem, Layer, Path } from "effect";
import { HttpClient, HttpClientRequest } from "effect/unstable/http";
import { RpcClient, RpcSerialization } from "effect/unstable/rpc";
import type { Rpc, RpcGroup, RpcClientError } from "effect/unstable/rpc";

import { readDescriptor } from "./discovery.ts";
import { TrackerTransportError } from "./errors.ts";
import { TrackerRpc } from "./rpc-contract.ts";

type TrackerProcedures = RpcGroup.Rpcs<typeof TrackerRpc>;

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

        // Resolve discovery for each call so the desktop main process survives tracker restarts.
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

            return yield* RpcClient.make(TrackerRpc).pipe(
              Effect.flatMap(use),
              Effect.provide(protocol),
              Effect.scoped
            );
          }).pipe(
            // Allow Screenpipe's 30-second startup window and child cleanup to finish.
            Effect.timeout("45 seconds"),
            Effect.catchTag(["RpcClientError", "TimeoutError"], (cause) =>
              Effect.fail(new TrackerTransportError({ cause }))
            )
          );

        return TrackerConnection.of({
          getCaptureStatus: () => withClient((rpc) => rpc.getCaptureStatus()),
          setCapturePreference: (payload) =>
            withClient((rpc) => rpc.setCapturePreference(payload)),
          retryScreenpipeStartup: () =>
            withClient((rpc) => rpc.retryScreenpipeStartup()),
          getActivitySummary: (payload) =>
            withClient((rpc) => rpc.getActivitySummary(payload)),
          shutdown: () => withClient((rpc) => rpc.shutdown()),
        });
      })
    );
}
