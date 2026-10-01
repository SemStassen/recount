import { createServer } from "node:http";

import { NodeHttpServer } from "@effect/platform-node";
import { generateUUID } from "@recount/kernel";
import { Context, Effect, FileSystem, Layer, Path, Predicate } from "effect";
import {
  HttpIncomingMessage,
  HttpRouter,
  HttpServerResponse,
} from "effect/unstable/http";
import { RpcSerialization, RpcServer } from "effect/unstable/rpc";

import type { TrackerDescriptor } from "../../shared/tracker-connection/discovery.ts";
import { TrackerTransportError } from "../../shared/tracker-connection/errors.ts";
import { TrackerRpc } from "../../shared/tracker-connection/rpc-contract.ts";
import { RpcShutdown } from "./shutdown.ts";

const trackerHost = "127.0.0.1";

interface TrackerServerShape {
  readonly shutdownRequested: Effect.Effect<void>;
}

/** Owns authenticated loopback RPC and its discovery file for the tracker lifetime. */
export class TrackerServer extends Context.Service<
  TrackerServer,
  TrackerServerShape
>()("@recount/desktop/TrackerServer") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      TrackerServer,
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const descriptorPath = path.join(dataDirectory, "tracker.json");

        const token = generateUUID();

        yield* fileSystem
          .makeDirectory(dataDirectory, { recursive: true, mode: 0o700 })
          .pipe(
            Effect.mapError((cause) => new TrackerTransportError({ cause }))
          );

        const shutdown = yield* RpcShutdown;

        const handle = yield* RpcServer.toHttpEffect(TrackerRpc).pipe(
          Effect.provide(RpcSerialization.layerJson)
        );

        const server = yield* NodeHttpServer.make(createServer, {
          host: trackerHost,
          port: 0,
        }).pipe(
          Effect.mapError((cause) => new TrackerTransportError({ cause }))
        );

        if (!Predicate.isTagged("TcpAddress")(server.address)) {
          return yield* new TrackerTransportError({
            cause: "Tracker did not bind a TCP loopback address.",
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
            Effect.tap(() => shutdown.markResponseBuffered),
            Effect.provideService(
              HttpIncomingMessage.MaxBodySize,
              FileSystem.Size(1024 * 1024)
            )
          );
        });

        const httpApp = yield* HttpRouter.toHttpEffect(routes);
        yield* server.serve(httpApp);

        const descriptor: TrackerDescriptor = {
          version: 3,
          host: trackerHost,
          port: server.address.port,
          token,
          pid: process.pid,
        };

        yield* Effect.acquireRelease(
          fileSystem
            .writeFileString(descriptorPath, JSON.stringify(descriptor), {
              mode: 0o600,
            })
            .pipe(
              Effect.mapError((cause) => new TrackerTransportError({ cause }))
            ),
          () =>
            fileSystem
              .remove(descriptorPath, { force: true })
              .pipe(Effect.ignore)
        );

        return TrackerServer.of({
          shutdownRequested: shutdown.awaitRequested,
        });
      })
    );
}
