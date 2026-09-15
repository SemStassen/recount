import {
  Cause,
  Context,
  Effect,
  FileSystem,
  Layer,
  Path,
  Schema,
} from "effect";
import { HttpClient, HttpClientRequest } from "effect/unstable/http";
import {
  RpcClient,
  RpcSerialization,
  RpcClientError,
} from "effect/unstable/rpc";
import type { Rpc, RpcGroup } from "effect/unstable/rpc";

import { TrackerRpcs } from "./protocol.ts";

export const TrackerDescriptor = Schema.Struct({
  version: Schema.Literal(2),
  host: Schema.Literal("127.0.0.1"),
  port: Schema.Number,
  token: Schema.String,
  pid: Schema.Number,
});
export type TrackerDescriptor = typeof TrackerDescriptor.Type;

export class TrackerTransportError extends Schema.TaggedError<TrackerTransportError>()(
  "desktop/TrackerTransportError",
  { cause: Schema.Unknown }
) {}

export const readDescriptor = (
  fileSystem: FileSystem.FileSystem,
  descriptorPath: string
) =>
  fileSystem
    .readFileString(descriptorPath)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(TrackerDescriptor))
      )
    );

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
            Effect.mapError((cause) => {
              if (
                cause instanceof RpcClientError.RpcClientError ||
                Cause.isTimeoutError(cause)
              ) {
                return new TrackerTransportError({ cause });
              }
              return cause;
            })
          );
        return TrackerConnection.of({
          getStatus: () => withClient((rpc) => rpc.getStatus()),
          setCapturePreference: (payload) =>
            withClient((rpc) => rpc.setCapturePreference(payload)),
          updateAuthorization: (payload) =>
            withClient((rpc) => rpc.updateAuthorization(payload)),
          retryCollector: () => withClient((rpc) => rpc.retryCollector()),
          getActivitySummary: (payload) =>
            withClient((rpc) => rpc.getActivitySummary(payload)),
          shutdown: () => withClient((rpc) => rpc.shutdown()),
        });
      })
    );
}
