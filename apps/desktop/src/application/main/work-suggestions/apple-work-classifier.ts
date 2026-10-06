import { WorkSuggestionError } from "@recount/interface/platform";
import type { WorkSuggestionRequest } from "@recount/interface/platform";
import {
  Config,
  Deferred,
  Effect,
  Option,
  Queue,
  Schema,
  Stream,
} from "effect";
import { ChildProcess } from "effect/unstable/process";

import { compactEvidence } from "./preparation.ts";
import type { Candidate } from "./preparation.ts";
import { Classification } from "./workflow.ts";

const nativeReply = Schema.Union([
  Schema.Struct({
    version: Schema.Literal(1),
    requestId: Schema.String,
    ...Classification.fields,
  }),
  Schema.Struct({
    version: Schema.Literal(1),
    requestId: Schema.String,
    error: Schema.Literals(["unavailable", "limitExceeded", "failed"]),
  }),
]);

type NativeReply = typeof nativeReply.Type;

const encoder = new TextEncoder();

/** One serial native classifier, with streams and termination owned by the run scope. */
export const acquireAppleWorkClassifier = Effect.fn(
  "desktop/acquireAppleWorkClassifier"
)(
  function* (path: string) {
    const owner = yield* Effect.scope;
    const input = yield* Queue.unbounded<Uint8Array>();

    const searchPath = Option.getOrUndefined(
      yield* Config.option(Config.string("PATH"))
    );

    const home = Option.getOrUndefined(
      yield* Config.option(Config.string("HOME"))
    );

    const child = yield* ChildProcess.make(path, [], {
      stdin: Stream.fromQueue(input),
      stdout: "pipe",
      stderr: "ignore",
      env: { PATH: searchPath, HOME: home },
      forceKillAfter: "2 seconds",
    }).pipe(
      Effect.mapError(() => new WorkSuggestionError({ reason: "failed" }))
    );

    let pending:
      | Deferred.Deferred<NativeReply, WorkSuggestionError>
      | undefined;

    let buffer = "";
    let isClosed = false;
    let isReading = false;

    const fail = Effect.gen(function* () {
      isClosed = true;

      if (pending) {
        yield* Deferred.fail(
          pending,
          new WorkSuggestionError({ reason: "failed" })
        );
        pending = undefined;
      }

      yield* child.kill({ forceKillAfter: "2 seconds" }).pipe(Effect.ignore);
    });

    const read = child.stdout.pipe(
      Stream.decodeText,
      Stream.runForEach(
        Effect.fn("desktop/AppleWorkClassifier.read")(function* (chunk) {
          buffer += chunk;

          if (encoder.encode(buffer).byteLength > 16_384) {
            yield* fail;

            return;
          }

          const boundary = buffer.indexOf("\n");

          if (boundary === -1) {
            return;
          }

          const line = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 1);
          const response = pending;

          if (!response || buffer.length > 0) {
            yield* fail;

            return;
          }

          pending = undefined;
          yield* Deferred.complete(
            response,
            Schema.decodeUnknownEffect(Schema.fromJsonString(nativeReply))(
              line
            ).pipe(
              Effect.mapError(
                () => new WorkSuggestionError({ reason: "invalidResult" })
              )
            )
          );
        })
      ),
      Effect.catchCause(() => fail),
      Effect.andThen(fail)
    );

    const exchange = Effect.fn("desktop/AppleWorkClassifier.exchange")(
      function* (payload: string) {
        return yield* Effect.uninterruptibleMask((restore) =>
          Effect.gen(function* () {
            if (isClosed || pending) {
              return yield* new WorkSuggestionError({ reason: "failed" });
            }

            const response = yield* Deferred.make<
              NativeReply,
              WorkSuggestionError
            >();

            pending = response;

            if (!isReading) {
              isReading = true;
              yield* read.pipe(Effect.interruptible, Effect.forkIn(owner));
            }

            yield* Queue.offer(input, encoder.encode(`${payload}\n`));

            return yield* restore(
              Deferred.await(response).pipe(
                Effect.timeout("60 seconds"),
                Effect.mapError((error) =>
                  error instanceof WorkSuggestionError
                    ? error
                    : new WorkSuggestionError({ reason: "failed" })
                )
              )
            ).pipe(Effect.onError(() => fail));
          })
        );
      }
    );

    const classify = Effect.fn("desktop/AppleWorkClassifier.classify")(
      function* (candidate: Candidate, request: WorkSuggestionRequest) {
        const payload = {
          version: 1,
          requestId: `${request.runId}:${candidate.id}`,
          candidateId: candidate.id,
          evidence: compactEvidence(candidate),
          projects: request.projects,
          activities: request.activities,
        };

        const encoded = JSON.stringify(payload);

        if (encoder.encode(encoded).byteLength > 16_384) {
          return yield* new WorkSuggestionError({ reason: "limitExceeded" });
        }

        const reply = yield* exchange(encoded);

        if (reply.requestId !== payload.requestId) {
          return yield* new WorkSuggestionError({ reason: "invalidResult" });
        }

        if ("error" in reply) {
          return yield* new WorkSuggestionError({ reason: reply.error });
        }

        return reply;
      }
    );

    return { classify };
  },
  Effect.mapError((error) =>
    error instanceof WorkSuggestionError
      ? error
      : new WorkSuggestionError({ reason: "failed" })
  )
);
