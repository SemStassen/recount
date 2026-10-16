import { createServer } from "node:http";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { generateUUID } from "@recount/kernel";
import { ByteSize, Effect, FileSystem, Layer, Path, Predicate } from "effect";
import {
  HttpIncomingMessage,
  HttpRouter,
  HttpServerResponse,
} from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";

import type { RecorderDescriptor } from "../../shared/recorder-connection/protocol.ts";
import {
  recorderDescriptorFilename,
  RecorderTransportError,
  RecorderRpc,
} from "../../shared/recorder-connection/protocol.ts";

const recorderHost = "127.0.0.1";

/** Owns authenticated loopback RPC and its discovery file for the recorder lifetime. */
export const RecorderServerLayer = (dataDirectory: string) =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const descriptorPath = path.join(
        dataDirectory,
        recorderDescriptorFilename
      );

      const token = generateUUID();

      yield* fileSystem
        .makeDirectory(dataDirectory, { recursive: true, mode: 0o700 })
        .pipe(
          Effect.mapError((cause) => new RecorderTransportError({ cause }))
        );

      const handle = yield* RpcServer.toHttpEffect(RecorderRpc).pipe(
        Effect.provide(RpcSerialization.layerJson)
      );

      const server = yield* NodeHttpServer.make(createServer, {
        host: recorderHost,
        port: 0,
      }).pipe(
        Effect.mapError((cause) => new RecorderTransportError({ cause }))
      );

      if (Predicate.isTagged("UnixPathAddress")(server.address)) {
        return yield* new RecorderTransportError({
          cause: "Recorder did not bind a TCP loopback address.",
        });
      }

      const routes = HttpRouter.add("POST", "/rpc", (request) => {
        if (request.headers.authorization !== `Bearer ${token}`) {
          return Effect.succeed(HttpServerResponse.empty({ status: 401 }));
        }

        if (Number(request.headers["content-length"]) > 1024 * 1024) {
          return Effect.succeed(HttpServerResponse.empty({ status: 413 }));
        }

        // Read once under the limit. Parse failures retain their HttpServerError type.
        return request.text.pipe(
          Effect.andThen(handle),
          Effect.provideService(
            HttpIncomingMessage.MaxBodySize,
            ByteSize.mebibytes(1)
          )
        );
      });

      const httpApp = yield* HttpRouter.toHttpEffect(routes);
      yield* server.serve(httpApp);

      const descriptor: RecorderDescriptor = {
        version: 1,
        host: recorderHost,
        port: server.address.port,
        token,
      };

      return yield* Effect.acquireRelease(
        fileSystem
          .writeFileString(descriptorPath, JSON.stringify(descriptor), {
            mode: 0o600,
          })
          .pipe(
            Effect.mapError((cause) => new RecorderTransportError({ cause }))
          ),
        () =>
          fileSystem.remove(descriptorPath, { force: true }).pipe(Effect.ignore)
      );
    })
  );
