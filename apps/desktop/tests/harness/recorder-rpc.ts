import * as NodeServices from "@effect/platform-node/NodeServices";
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";
import { FetchHttpClient } from "effect/http";

import { RecorderRpcHandlersLayer } from "../../src/recorder/rpc/handlers.ts";
import { RecorderServerLayer } from "../../src/recorder/rpc/server.ts";
import { RecorderConnection } from "../../src/shared/recorder-connection/client.ts";
import {
  RecorderDescriptor,
  recorderDescriptorFilename,
} from "../../src/shared/recorder-connection/protocol.ts";

export const recorderRpcDependenciesLayer = Layer.merge(
  NodeServices.layer,
  FetchHttpClient.layer
);

/** The caller's scope owns the directory/client; startServer uses its execution scope. */
export const acquireRecorderRpcHarness = Effect.fnUntraced(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const directory = yield* fs.makeTempDirectoryScoped({
    prefix: "recount-rpc-",
  });

  const context = yield* Layer.build(RecorderConnection.layer(directory));

  const startServer = Effect.fnUntraced(function* () {
    yield* RecorderServerLayer(directory).pipe(
      Layer.provide(RecorderRpcHandlersLayer),
      Layer.build
    );

    const descriptor = yield* fs
      .readFileString(path.join(directory, recorderDescriptorFilename))
      .pipe(
        Effect.flatMap(
          Schema.decodeUnknownEffect(Schema.fromJsonString(RecorderDescriptor))
        )
      );

    return {
      descriptor,
      url: `http://${descriptor.host}:${descriptor.port}`,
    };
  });

  return {
    directory,
    client: Context.get(context, RecorderConnection),
    startServer,
  };
});
