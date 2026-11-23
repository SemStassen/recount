import assert from "node:assert/strict";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as NodeSocket from "@effect/platform-node/NodeSocket";
import { CaptureStatus } from "@recount/app-ui/host";
import {
  Console,
  Deferred,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Schedule,
  Schema,
  Stream,
} from "effect";
import { ChildProcess } from "effect/process";
import { Socket } from "effect/socket";

import { desktopIpc } from "../src/ipc/contracts.ts";

const program = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (process.platform !== "darwin" || process.arch !== "arm64") {
    return yield* Effect.die(
      new Error("The packaged smoke test requires Apple Silicon macOS.")
    );
  }

  const contents = path.resolve(
    import.meta.dirname,
    "../dist/package/mac-arm64/Recount.app/Contents"
  );

  const executablePath = path.join(contents, "MacOS/Recount");
  const resources = path.join(contents, "Resources");

  const data = yield* fileSystem.makeTempDirectoryScoped({
    prefix: "recount-packaged-smoke-",
  });

  // Bundled binaries run with a bare PATH and no HOME, as they would for a
  // user without developer tools.
  const env = {
    RECOUNT_DESKTOP_DATA_DIR: data,
    PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
  };

  const run = (command: string, args: Array<string>) =>
    Effect.scoped(
      Effect.gen(function* () {
        const child = yield* ChildProcess.make(command, args, {
          env,
          stdin: "ignore",
          stderr: "inherit",
        });

        const stdout = yield* child.stdout.pipe(
          Stream.decodeText(),
          Stream.mkString
        );

        const exitCode = yield* child.exitCode;

        if (exitCode !== 0) {
          return yield* Effect.die(
            new Error(`${command} exited with status ${exitCode}.`)
          );
        }

        return stdout;
      })
    ).pipe(Effect.timeout("30 seconds"), Effect.orDie);

  for (const resource of [
    "screenpipe/darwin/screenpipe",
    "screenpipe/licenses/LICENSE.md",
    "screenpipe/licenses/UPSTREAM.md",
    "screenpipe/licenses/ffmpeg/LICENSE.md",
    "screenpipe/licenses/ffmpeg/COPYING.GPLv2",
    "screenpipe/licenses/ffmpeg/PROVENANCE.md",
    "work-classifier/recount-work-classifier",
  ]) {
    if (!(yield* fileSystem.exists(path.join(resources, resource)))) {
      return yield* Effect.die(new Error(`Missing packaged ${resource}.`));
    }
  }

  const engine = path.join(resources, "screenpipe/darwin");

  const screenpipeVersion = yield* run(path.join(engine, "screenpipe"), [
    "--version",
  ]);

  assert.match(screenpipeVersion, /screenpipe/iu);

  // Exercise the same H.265 encoding and frame extraction dependencies as
  // snapshot compaction, using synthetic pixels.
  for (const name of ["ffmpeg", "ffprobe"]) {
    const toolVersion = yield* run(path.join(engine, name), ["-version"]);
    assert.match(toolVersion, new RegExp(`^${name} version 8\\.0 `, "u"));
  }

  const video = path.join(data, "synthetic.mp4");
  yield* run(path.join(engine, "ffmpeg"), [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=blue:s=64x64:r=1",
    "-frames:v",
    "2",
    "-c:v",
    "libx265",
    "-x265-params",
    "pools=1:frame-threads=1:log-level=error",
    "-tag:v",
    "hvc1",
    video,
  ]);

  const probeOutput = yield* run(path.join(engine, "ffprobe"), [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-count_frames",
    "-show_entries",
    "stream=width,height,nb_read_frames",
    "-of",
    "csv=p=0",
    video,
  ]);

  assert.match(probeOutput, /^64,64,2\s*$/u);
  const frame = path.join(data, "synthetic.jpg");
  yield* run(path.join(engine, "ffmpeg"), [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-y",
    "-i",
    video,
    "-frames:v",
    "1",
    frame,
  ]);
  const jpeg = yield* fileSystem.readFile(frame);

  assert.deepEqual([...jpeg.subarray(0, 2)], [0xff, 0xd8]);

  yield* fileSystem.writeFileString(
    path.join(data, "recorder-preferences.json"),
    JSON.stringify({ isCaptureEnabled: false }),
    { mode: 0o600 }
  );

  // Port 0 lets Chromium choose a free port. Chromium prints the endpoint on stderr.
  const desktop = yield* ChildProcess.make(
    executablePath,
    ["--remote-debugging-port=0"],
    { env, stdin: "ignore", stdout: "inherit", stderr: "pipe" }
  );

  const browserEndpoint = yield* Deferred.make<string>();

  yield* desktop.stderr.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.runForEach((line) =>
      Effect.gen(function* () {
        yield* Console.error(line);

        const endpoint = /DevTools listening on (?<endpoint>ws:\/\/\S+)/u.exec(
          line
        )?.groups?.endpoint;

        if (endpoint !== undefined) {
          yield* Deferred.succeed(browserEndpoint, endpoint);
        }
      })
    ),
    Effect.forkScoped
  );

  // The packaged app is driven over the Chrome DevTools Protocol, so the
  // smoke test needs no automation hooks inside the app.
  const socket = yield* Socket.makeWebSocket(
    Deferred.await(browserEndpoint).pipe(
      Effect.timeout("30 seconds"),
      Effect.orDie
    )
  );

  const writer = yield* socket.writer;
  const read = yield* Socket.readerString(socket);

  const replies = new Map<number, Deferred.Deferred<unknown>>();
  const rendererErrors: Array<string> = [];

  const CdpMessage = Schema.fromJsonString(
    Schema.Struct({
      id: Schema.optional(Schema.Finite),
      result: Schema.optional(Schema.Unknown),
      error: Schema.optional(Schema.Struct({ message: Schema.String })),
      method: Schema.optional(Schema.String),
      params: Schema.optional(
        Schema.Struct({
          exceptionDetails: Schema.optional(
            Schema.Struct({
              text: Schema.String,
              exception: Schema.optional(
                Schema.Struct({ description: Schema.optional(Schema.String) })
              ),
            })
          ),
        })
      ),
    })
  );

  yield* Effect.gen(function* () {
    for (const raw of yield* read) {
      const message = yield* Schema.decodeEffect(CdpMessage)(raw);

      if (message.method === "Runtime.exceptionThrown") {
        const details = message.params?.exceptionDetails;

        const text =
          details?.exception?.description ?? details?.text ?? "unknown";

        rendererErrors.push(text);
        yield* Console.error(`Packaged renderer error: ${text}`);
      }

      const reply =
        message.id === undefined ? undefined : replies.get(message.id);

      if (reply !== undefined) {
        yield* message.error === undefined
          ? Deferred.succeed(reply, message.result)
          : Deferred.die(reply, new Error(message.error.message));
      }
    }
  }).pipe(Effect.forever, Effect.orDie, Effect.forkScoped);

  let nextId = 0;

  const send = Effect.fnUntraced(
    function* (
      method: string,
      params: Record<string, Schema.Json> = {},
      sessionId?: string
    ) {
      nextId += 1;
      const id = nextId;
      const reply = yield* Deferred.make<unknown>();
      replies.set(id, reply);
      yield* writer.write(JSON.stringify({ id, method, params, sessionId }));

      return yield* Deferred.await(reply).pipe(
        Effect.ensuring(Effect.sync(() => replies.delete(id)))
      );
    },
    Effect.timeout("15 seconds"),
    Effect.orDie
  );

  const pages = send("Target.getTargets").pipe(
    Effect.flatMap(
      Schema.decodeUnknownEffect(
        Schema.Struct({
          targetInfos: Schema.Array(
            Schema.Struct({ targetId: Schema.String, type: Schema.String })
          ),
        })
      )
    ),
    Effect.map(({ targetInfos }) =>
      targetInfos.filter((target) => target.type === "page")
    ),
    Effect.orDie
  );

  const dashboard = yield* pages.pipe(
    Effect.flatMap((targets) => Effect.fromNullishOr(targets[0])),
    Effect.retry(Schedule.spaced("100 millis")),
    Effect.timeout("30 seconds"),
    Effect.orDie
  );

  const { sessionId } = yield* send("Target.attachToTarget", {
    targetId: dashboard.targetId,
    flatten: true,
  }).pipe(
    Effect.flatMap(
      Schema.decodeUnknownEffect(Schema.Struct({ sessionId: Schema.String }))
    ),
    Effect.orDie
  );

  yield* send("Runtime.enable", {}, sessionId);

  const evaluate = (expression: string) =>
    send(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      sessionId
    ).pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(
          Schema.Struct({
            result: Schema.Struct({ value: Schema.optional(Schema.Json) }),
            exceptionDetails: Schema.optional(
              Schema.Struct({ text: Schema.String })
            ),
          })
        )
      ),
      Effect.flatMap(({ result, exceptionDetails }) =>
        exceptionDetails === undefined
          ? Effect.succeed(result.value ?? null)
          : Effect.die(new Error(exceptionDetails.text))
      ),
      Effect.orDie
    );

  yield* evaluate(
    `window.recount !== undefined && document.querySelector("#root > *") !== null`
  ).pipe(
    Effect.repeat({
      schedule: Schedule.spaced("100 millis"),
      until: (isReady) => isReady === true,
    }),
    Effect.timeout("30 seconds"),
    Effect.orDie
  );

  const status = yield* evaluate(
    "window.recount.recordedActivity.getCaptureStatus()"
  ).pipe(
    Effect.flatMap(desktopIpc.recordedActivity.getCaptureStatus.decode),
    Effect.repeat({
      schedule: Schedule.spaced("100 millis"),
      until: (value) => value.historyAvailability === "available",
    }),
    Effect.timeout("15 seconds"),
    Effect.orDie
  );

  assert.equal(status.isCaptureEnabled, false);
  assert.ok(CaptureStatus.isAnyOf(["Stopped"])(status.capture));

  // Closing the dashboard leaves the process, tray, and recording engine running.
  yield* send("Target.closeTarget", { targetId: dashboard.targetId });

  yield* pages.pipe(
    Effect.repeat({
      schedule: Schedule.spaced("100 millis"),
      until: (targets) => targets.length === 0,
    }),
    Effect.timeout("5 seconds"),
    Effect.orDie
  );

  const exitAfterClose = yield* desktop.exitCode.pipe(
    Effect.timeoutOption("5 seconds"),
    Effect.orDie
  );

  if (Option.isSome(exitAfterClose)) {
    return yield* Effect.die(
      new Error(
        `Closing the dashboard quit Recount with status ${exitAfterClose.value}.`
      )
    );
  }

  assert.deepEqual(rendererErrors, []);

  return yield* Console.log(
    "Packaged app smoke passed: Apple Silicon, native resources/notices, synthetic H.265 encode/probe/JPEG extraction, renderer/preload IPC, and capture lifetime after the dashboard closes. Capture remained disabled."
  );
});

NodeRuntime.runMain(
  program.pipe(
    Effect.scoped,
    Effect.provide(
      Layer.merge(NodeServices.layer, NodeSocket.layerWebSocketConstructor)
    )
  )
);
