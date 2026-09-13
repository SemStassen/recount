import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";

import type { Scope } from "effect";
import { Context, Deferred, Effect, Layer, Schema } from "effect";

import type { TrackerController } from "./controller.ts";
import {
  trackerDescriptorPath,
  trackerLockPath,
  trackerSocketPath,
} from "./paths.ts";
import { createTrackerRpcHandler } from "./rpc.ts";
import type { TrackerRpcRequest } from "./rpc.ts";

const TrackerDescriptor = Schema.Struct({
  version: Schema.Literal(1),
  socketPath: Schema.String,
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

export class TrackerAlreadyRunningError extends Schema.TaggedError<TrackerAlreadyRunningError>()(
  "desktop/TrackerAlreadyRunningError",
  {}
) {}

const request = async (
  descriptor: TrackerDescriptor,
  operation: TrackerRpcRequest
): Promise<unknown> =>
  // oxlint-disable-next-line promise/avoid-new -- Node's local-socket client is callback-based.
  await new Promise((resolve, reject) => {
    const body = JSON.stringify(operation);
    const clientRequest = http.request(
      {
        socketPath: descriptor.socketPath,
        path: "/rpc",
        method: "POST",
        headers: {
          authorization: `Bearer ${descriptor.token}`,
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body),
        },
      },
      (response) => {
        const chunks: Array<Buffer> = [];
        response.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });
        response.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf-8")));
          } catch (error) {
            reject(
              error instanceof Error
                ? error
                : new Error("Tracker returned malformed JSON.")
            );
          }
        });
      }
    );
    clientRequest.once("error", reject);
    clientRequest.end(body);
  });

const readDescriptor = async (
  dataDirectory: string
): Promise<TrackerDescriptor> => {
  const contents = await readFile(
    trackerDescriptorPath(dataDirectory),
    "utf-8"
  );
  return await Schema.decodeUnknownPromise(TrackerDescriptor)(
    JSON.parse(contents)
  );
};

export interface TrackerConnectionService {
  readonly call: (
    operation: TrackerRpcRequest
  ) => Effect.Effect<unknown, TrackerTransportError>;
}

export class TrackerConnection extends Context.Service<
  TrackerConnection,
  TrackerConnectionService
>()("@recount/desktop/TrackerConnection") {
  static readonly layer = (dataDirectory: string) =>
    Layer.succeed(TrackerConnection, makeTrackerConnection(dataDirectory));
}

export const makeTrackerConnection = (
  dataDirectory: string
): TrackerConnectionService =>
  TrackerConnection.of({
    call: (operation) =>
      Effect.tryPromise({
        try: async () =>
          await request(await readDescriptor(dataDirectory), operation),
        catch: (cause) => new TrackerTransportError({ cause }),
      }),
  });

interface TrackerServerOptions<E, R> {
  readonly dataDirectory: string;
  readonly controller: Effect.Effect<TrackerController, E, R>;
}

export interface TrackerServer {
  readonly shutdownRequested: Effect.Effect<void>;
}

const trackerResponding = async (dataDirectory: string): Promise<boolean> => {
  try {
    const descriptor = await readDescriptor(dataDirectory);
    await request(descriptor, { method: "getStatus", payload: {} });
    return true;
  } catch {
    return false;
  }
};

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

const readLock = async (lockPath: string) =>
  await Schema.decodeUnknownPromise(TrackerLock)(
    JSON.parse(await readFile(lockPath, "utf-8"))
  );

const claimSingleton = async (
  dataDirectory: string,
  token: string
): Promise<boolean> => {
  const lockPath = trackerLockPath(dataDirectory);
  const claim = async (attempt: number): Promise<boolean> => {
    try {
      await writeFile(lockPath, JSON.stringify({ pid: process.pid, token }), {
        encoding: "utf-8",
        flag: "wx",
        mode: 0o600,
      });
      return true;
    } catch (error) {
      if (
        typeof error !== "object" ||
        error === null ||
        !("code" in error) ||
        error.code !== "EEXIST"
      ) {
        throw error;
      }
      if (await trackerResponding(dataDirectory)) {
        return false;
      }
      try {
        const stored = await readLock(lockPath);
        if (processExists(stored.pid)) {
          return false;
        }
      } catch {
        // A malformed lock without a responding process is stale.
      }
      await rm(lockPath, { force: true });
      return attempt === 0 ? await claim(1) : false;
    }
  };
  return await claim(0);
};

const releaseSingleton = async (
  dataDirectory: string,
  token: string
): Promise<void> => {
  const lockPath = trackerLockPath(dataDirectory);
  try {
    const stored = await readLock(lockPath);
    if (stored.token === token) {
      await rm(lockPath, { force: true });
    }
  } catch {
    // Missing or malformed ownership state cannot belong to this instance.
  }
};

/** Owns the authenticated local socket and publishes its user-readable descriptor. */
export const makeTrackerServer = <E, R>({
  dataDirectory,
  controller,
}: TrackerServerOptions<E, R>): Effect.Effect<
  TrackerServer,
  E | TrackerAlreadyRunningError | TrackerTransportError,
  R | Scope.Scope
> =>
  Effect.gen(function* () {
    const socketPath = trackerSocketPath(dataDirectory);
    const descriptorPath = trackerDescriptorPath(dataDirectory);
    const token = randomUUID();
    yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: async () => {
          await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
          return await claimSingleton(dataDirectory, token);
        },
        catch: (cause) => new TrackerTransportError({ cause }),
      }).pipe(
        Effect.flatMap((claimed) =>
          claimed
            ? Effect.void
            : Effect.fail(new TrackerAlreadyRunningError({}))
        )
      ),
      () =>
        Effect.promise(async () => {
          await releaseSingleton(dataDirectory, token);
        })
    );

    const responding = yield* Effect.tryPromise({
      try: async () => await trackerResponding(dataDirectory),
      catch: (cause) => new TrackerTransportError({ cause }),
    });
    if (responding) {
      return yield* new TrackerAlreadyRunningError({});
    }

    const capability = yield* controller;
    const shutdown = yield* Deferred.make<boolean>();
    const handle = createTrackerRpcHandler(capability, token);
    const server = http.createServer((incoming, outgoing) => {
      const chunks: Array<Buffer> = [];
      let size = 0;
      incoming.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size <= 1024 * 1024) {
          chunks.push(chunk);
        }
      });
      incoming.on("end", () => {
        const finish = Effect.gen(function* () {
          if (incoming.method !== "POST" || incoming.url !== "/rpc") {
            outgoing.writeHead(404).end();
            return;
          }
          if (size > 1024 * 1024) {
            outgoing.writeHead(413).end();
            return;
          }
          let body: unknown;
          try {
            body = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
          } catch {
            outgoing
              .writeHead(400, { "content-type": "application/json" })
              .end(JSON.stringify({ ok: false, error: "invalidRequest" }));
            return;
          }
          const reply = yield* handle(incoming.headers.authorization, body);
          outgoing
            .writeHead(reply.status, { "content-type": "application/json" })
            .end(JSON.stringify(reply.body));
          if (
            typeof body === "object" &&
            body !== null &&
            "method" in body &&
            body.method === "shutdown" &&
            reply.status === 200
          ) {
            yield* Deferred.succeed(shutdown, true);
          }
        });
        Effect.runFork(
          finish.pipe(
            Effect.catchCause((cause) =>
              Effect.logError("[tracker] local IPC request failed.", cause)
            )
          )
        );
      });
    });

    yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: async () => {
          await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
          await rm(descriptorPath, { force: true });
          if (process.platform !== "win32") {
            await rm(socketPath, { force: true });
          }
          // oxlint-disable-next-line promise/avoid-new -- Node's server listen API is callback-based.
          await new Promise<void>((resolve, reject) => {
            server.once("error", reject);
            server.listen(socketPath, () => {
              server.removeListener("error", reject);
              resolve();
            });
          });
          const descriptor: TrackerDescriptor = {
            version: 1,
            socketPath,
            token,
            pid: process.pid,
          };
          await writeFile(descriptorPath, JSON.stringify(descriptor), {
            encoding: "utf-8",
            mode: 0o600,
          });
        },
        catch: (cause) => new TrackerTransportError({ cause }),
      }),
      () =>
        Effect.tryPromise({
          try: async () => {
            // oxlint-disable-next-line promise/avoid-new -- Node's server close API is callback-based.
            await new Promise<void>((resolve, reject) => {
              server.close((error) => {
                if (error) {
                  reject(error);
                } else {
                  resolve();
                }
              });
            });
            await rm(descriptorPath, { force: true });
            if (process.platform !== "win32") {
              await rm(socketPath, { force: true });
            }
          },
          catch: (cause) => new TrackerTransportError({ cause }),
        }).pipe(
          Effect.catchCause((cause) =>
            Effect.logError("[tracker] local IPC cleanup failed.", cause)
          )
        )
    );

    return { shutdownRequested: Deferred.await(shutdown) };
  });
