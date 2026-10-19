import {
  Context,
  Duration,
  Effect,
  FileSystem,
  Layer,
  Path,
  Schema,
} from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { RpcClient, RpcSerialization } from "effect/rpc";
import type { Rpc, RpcGroup, RpcClientError } from "effect/rpc";

import {
  RecorderDescriptor,
  recorderDescriptorFilename,
  RecorderTransportError,
  RecorderRpc,
} from "./protocol.ts";

export { RecorderTransportError } from "./protocol.ts";

const readDescriptor = (
  fileSystem: FileSystem.FileSystem,
  descriptorPath: string
) =>
  fileSystem
    .readFileString(descriptorPath)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(RecorderDescriptor))
      )
    );

type RecorderProcedures = RpcGroup.Rpcs<typeof RecorderRpc>;

export type RecorderConnectionShape = {
  readonly [R in RecorderProcedures as R["_tag"]]: (
    payload: Rpc.PayloadConstructor<R>
  ) => Effect.Effect<Rpc.Success<R>, Rpc.Error<R> | RecorderTransportError>;
};

export class RecorderConnection extends Context.Service<
  RecorderConnection,
  RecorderConnectionShape
>()("@recount/desktop/RecorderConnection") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      RecorderConnection,
      Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const descriptorPath = path.join(
          dataDirectory,
          recorderDescriptorFilename
        );

        // Resolve discovery for each call so the application main process survives recorder restarts.
        const withClient = <A, E>(
          use: (
            rpc: RpcClient.RpcClient<
              RecorderProcedures,
              RpcClientError.RpcClientError
            >
          ) => Effect.Effect<A, E | RpcClientError.RpcClientError>,
          // Allow Screenpipe's 30-second startup window and child cleanup to finish.
          timeout: Duration.Input = "45 seconds"
        ) =>
          Effect.gen(function* () {
            const descriptor = yield* readDescriptor(
              fileSystem,
              descriptorPath
            ).pipe(
              Effect.mapError((cause) => new RecorderTransportError({ cause }))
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

            return yield* RpcClient.make(RecorderRpc).pipe(
              Effect.flatMap(use),
              Effect.provide(protocol),
              Effect.scoped
            );
          }).pipe(
            Effect.timeout(timeout),
            Effect.catchTag(["RpcClientError", "TimeoutError"], (cause) =>
              Effect.fail(new RecorderTransportError({ cause }))
            )
          );

        return RecorderConnection.of({
          // Complete evidence reads paginate twice to verify a stable snapshot;
          // cancellation and shutdown still interrupt them.
          getRecordedActivityEvidence: (payload) =>
            withClient(
              (rpc) => rpc.getRecordedActivityEvidence(payload),
              Duration.infinity
            ),
          getCaptureStatus: () => withClient((rpc) => rpc.getCaptureStatus()),
          setCaptureEnabled: (payload) =>
            withClient((rpc) => rpc.setCaptureEnabled(payload)),
          retryCapture: () => withClient((rpc) => rpc.retryCapture()),
          getRecordedActivitySummary: (payload) =>
            withClient((rpc) => rpc.getRecordedActivitySummary(payload)),
        });
      })
    );
}
