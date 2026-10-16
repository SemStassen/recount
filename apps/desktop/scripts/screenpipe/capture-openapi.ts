import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as NodeSocketServer from "@effect/platform-node/NodeSocketServer";
import { generateUUID } from "@recount/kernel";
import {
  Effect,
  FileSystem,
  Layer,
  Path,
  Predicate,
  Schedule,
  Schema,
} from "effect";
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http";
import { ChildProcess } from "effect/process";

import { buildStamp, screenpipePaths, snapshotRevision } from "./config.ts";

const reservePort = Effect.scoped(
  Effect.gen(function* () {
    const server = yield* NodeSocketServer.make({ host: "127.0.0.1", port: 0 });

    if (Predicate.isTagged("UnixPathAddress")(server.address)) {
      return yield* Effect.die(
        new Error("Could not reserve a Screenpipe port.")
      );
    }

    return server.address.port;
  })
);

/** Capture from the built binary; the temporary process and data are scoped. */
const captureOpenapi = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { executablePath, buildStampPath, specPath } = yield* screenpipePaths;
  const stamp = yield* fileSystem.readFileString(buildStampPath);

  if (stamp !== (yield* buildStamp("release"))) {
    return yield* Effect.die(
      new Error("Screenpipe build is stale. Run the build command first.")
    );
  }

  const directory = yield* fileSystem.makeTempDirectoryScoped({
    prefix: "recount-openapi-",
  });

  const port = yield* reservePort;
  const key = generateUUID();

  const child = yield* ChildProcess.make(
    executablePath,
    [
      "record",
      "--port",
      String(port),
      "--data-dir",
      directory,
      "--disable-vision",
      "--disable-audio",
      "--disable-telemetry",
      "--disable-keyboard-capture",
      "--disable-clipboard-capture",
      "--disable-meeting-detector",
      "--disable-snapshot-compaction",
    ],
    {
      env: { SCREENPIPE_API_KEY: key },
      stdout: "ignore",
      stderr: "ignore",
      forceKillAfter: "3 seconds",
    }
  );

  const json = yield* HttpClient.get(`http://127.0.0.1:${port}/openapi.json`, {
    headers: { Authorization: `Bearer ${key}` },
  }).pipe(
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap((response) => response.text),
    Effect.retry(Schedule.spaced("250 millis")),
    Effect.timeout("30 seconds"),
    Effect.raceFirst(
      child.exitCode.pipe(
        Effect.flatMap((code) =>
          Effect.die(
            new Error(
              `Screenpipe exited before exporting OpenAPI (status ${code}).`
            )
          )
        )
      )
    )
  );

  const spec = yield* Schema.decodeEffect(
    Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown))
  )(json);

  yield* fileSystem.makeDirectory(path.dirname(specPath), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(
    specPath,
    `${JSON.stringify(
      {
        ...spec,
        "x-recount-screenpipe-snapshot-revision": snapshotRevision,
        "x-recount-screenpipe-source": stamp.trim(),
      },
      null,
      2
    )}\n`
  );

  yield* Effect.log(`Captured Screenpipe OpenAPI at ${specPath}.`);

  return yield* Effect.void;
});

NodeRuntime.runMain(
  Effect.scoped(captureOpenapi).pipe(
    Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
  )
);
