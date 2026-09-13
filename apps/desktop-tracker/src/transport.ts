import { createServer } from "node:http";

import { NodeHttpServer } from "@effect/platform-node";
import type { Scope } from "effect";
import {
  Context,
  Crypto,
  Deferred,
  Effect,
  FileSystem,
  Layer,
  Path,
  Result,
  Schema,
} from "effect";
import {
  HttpClient,
  HttpClientRequest,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/unstable/http";

import type { TrackerController } from "./controller.ts";
import { createTrackerRpcHandler } from "./rpc.ts";
import type { TrackerRpcRequest } from "./rpc.ts";

const trackerHost = "127.0.0.1";

const TrackerDescriptor = Schema.Struct({
  version: Schema.Literal(1),
  host: Schema.String,
  port: Schema.Number,
  token: Schema.String,
  pid: Schema.Number,
});
type TrackerDescriptor = typeof TrackerDescriptor.Type;

const TrackerLock = Schema.Struct({
  pid: Schema.Number,
  token: Schema.String,
});

export class TrackerTransportError extends Schema.TaggedError<TrackerTransportError>()(
  "desktop/TrackerTransportError",
  { cause: Schema.Unknown }
) {}

class TrackerAlreadyRunningError extends Schema.TaggedError<TrackerAlreadyRunningError>()(
  "desktop/TrackerAlreadyRunningError",
  {}
) {}

const request = (
  client: HttpClient.HttpClient,
  descriptor: TrackerDescriptor,
  operation: TrackerRpcRequest
) =>
  client
    .execute(
      HttpClientRequest.post(
        `http://${descriptor.host}:${descriptor.port}/rpc`
      ).pipe(
        HttpClientRequest.bearerToken(descriptor.token),
        HttpClientRequest.bodyJsonUnsafe(operation)
      )
    )
    .pipe(Effect.flatMap((response) => response.json));

const readDescriptor = (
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

export interface TrackerConnectionService {
  readonly call: (
    operation: TrackerRpcRequest
  ) => Effect.Effect<unknown, TrackerTransportError>;
}

export class TrackerConnection extends Context.Service<
  TrackerConnection,
  TrackerConnectionService
>()("@recount/desktop-tracker/TrackerConnection") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      TrackerConnection,
      Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const descriptorPath = path.join(dataDirectory, "tracker.json");
        return TrackerConnection.of({
          call: (operation) =>
            readDescriptor(fileSystem, descriptorPath).pipe(
              Effect.flatMap((descriptor) =>
                request(client, descriptor, operation)
              ),
              Effect.mapError((cause) => new TrackerTransportError({ cause }))
            ),
        });
      })
    );
}

interface TrackerServerOptions<E, R> {
  readonly dataDirectory: string;
  readonly controller: Effect.Effect<TrackerController, E, R>;
}

interface TrackerServer {
  readonly shutdownRequested: Effect.Effect<void>;
}

const trackerResponding = (
  client: HttpClient.HttpClient,
  fileSystem: FileSystem.FileSystem,
  descriptorPath: string
) =>
  Effect.option(
    readDescriptor(fileSystem, descriptorPath).pipe(
      Effect.flatMap((descriptor) =>
        request(client, descriptor, { method: "getStatus", payload: {} })
      )
    )
  ).pipe(Effect.map((result) => result._tag === "Some"));

const processExists = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "EPERM"
    );
  }
};

const readLock = (fileSystem: FileSystem.FileSystem, lockPath: string) =>
  fileSystem
    .readFileString(lockPath)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(TrackerLock))
      )
    );

const claimSingleton = (
  client: HttpClient.HttpClient,
  fileSystem: FileSystem.FileSystem,
  descriptorPath: string,
  lockPath: string,
  token: string
): Effect.Effect<boolean, unknown> => {
  const claim = (attempt: number): Effect.Effect<boolean, unknown> =>
    fileSystem
      .writeFileString(lockPath, JSON.stringify({ pid: process.pid, token }), {
        flag: "wx",
        mode: 0o600,
      })
      .pipe(
        Effect.as(true),
        Effect.matchEffect({
          onSuccess: Effect.succeed,
          onFailure: (error) => {
            if (error.reason._tag !== "AlreadyExists") {
              return Effect.fail(error);
            }
            return Effect.gen(function* () {
              if (
                yield* trackerResponding(client, fileSystem, descriptorPath)
              ) {
                return false;
              }
              const stored = yield* readLock(fileSystem, lockPath).pipe(
                Effect.option
              );
              if (stored._tag === "Some" && processExists(stored.value.pid)) {
                return false;
              }
              yield* fileSystem.remove(lockPath, { force: true });
              return attempt === 0 ? yield* claim(1) : false;
            });
          },
        })
      );
  return claim(0);
};

const releaseSingleton = (
  fileSystem: FileSystem.FileSystem,
  lockPath: string,
  token: string
) =>
  readLock(fileSystem, lockPath).pipe(
    Effect.flatMap((stored) =>
      stored.token === token
        ? fileSystem.remove(lockPath, { force: true })
        : Effect.void
    ),
    Effect.ignore
  );

/** Owns the authenticated loopback server and publishes its user-readable descriptor. */
export const makeTrackerServer = <E, R>({
  dataDirectory,
  controller,
}: TrackerServerOptions<E, R>): Effect.Effect<
  TrackerServer,
  E | TrackerAlreadyRunningError | TrackerTransportError,
  | Crypto.Crypto
  | FileSystem.FileSystem
  | HttpClient.HttpClient
  | Path.Path
  | R
  | Scope.Scope
> =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const crypto = yield* Crypto.Crypto;
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const descriptorPath = path.join(dataDirectory, "tracker.json");
    const lockPath = path.join(dataDirectory, "tracker.lock");
    const token = yield* crypto.randomUUIDv4.pipe(
      Effect.mapError((cause) => new TrackerTransportError({ cause }))
    );

    yield* Effect.acquireRelease(
      fileSystem
        .makeDirectory(dataDirectory, { recursive: true, mode: 0o700 })
        .pipe(
          Effect.andThen(
            claimSingleton(client, fileSystem, descriptorPath, lockPath, token)
          ),
          Effect.mapError((cause) => new TrackerTransportError({ cause })),
          Effect.flatMap((claimed) =>
            claimed
              ? Effect.void
              : Effect.fail(new TrackerAlreadyRunningError({}))
          )
        ),
      () => releaseSingleton(fileSystem, lockPath, token)
    );

    if (yield* trackerResponding(client, fileSystem, descriptorPath)) {
      return yield* new TrackerAlreadyRunningError({});
    }

    const capability = yield* controller;
    const shutdown = yield* Deferred.make<boolean>();
    const handle = createTrackerRpcHandler(capability, token);
    const server = yield* NodeHttpServer.make(createServer, {
      host: trackerHost,
      port: 0,
    }).pipe(Effect.mapError((cause) => new TrackerTransportError({ cause })));
    if (server.address._tag !== "TcpAddress") {
      return yield* new TrackerTransportError({
        cause: "Tracker did not bind a TCP loopback address.",
      });
    }

    const app = Effect.gen(function* () {
      const incoming = yield* HttpServerRequest.HttpServerRequest;
      if (incoming.method !== "POST" || incoming.url !== "/rpc") {
        return HttpServerResponse.empty({ status: 404 });
      }
      const bodyText = yield* incoming.text;
      if (new TextEncoder().encode(bodyText).byteLength > 1024 * 1024) {
        return HttpServerResponse.empty({ status: 413 });
      }
      const decoded = yield* Schema.decodeUnknownEffect(
        Schema.fromJsonString(Schema.Unknown)
      )(bodyText).pipe(Effect.result);
      if (Result.isFailure(decoded)) {
        return HttpServerResponse.jsonUnsafe(
          { ok: false, error: "invalidRequest" },
          { status: 400 }
        );
      }
      const body = decoded.success;
      const reply = yield* handle(incoming.headers.authorization, body);
      if (
        typeof body === "object" &&
        body !== null &&
        "method" in body &&
        body.method === "shutdown" &&
        reply.status === 200
      ) {
        yield* Deferred.succeed(shutdown, true);
      }
      return HttpServerResponse.jsonUnsafe(reply.body, {
        status: reply.status,
      });
    }).pipe(
      Effect.catchCause((cause) =>
        Effect.logError("[tracker] local IPC request failed.", cause).pipe(
          Effect.as(
            HttpServerResponse.jsonUnsafe(
              { ok: false, error: "internalError" },
              { status: 500 }
            )
          )
        )
      )
    );

    yield* server.serve(app);
    const descriptor: TrackerDescriptor = {
      version: 1,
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
        .pipe(Effect.mapError((cause) => new TrackerTransportError({ cause }))),
      () =>
        fileSystem.remove(descriptorPath, { force: true }).pipe(Effect.ignore)
    );

    return { shutdownRequested: Deferred.await(shutdown) };
  });
