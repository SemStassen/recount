import { WorkSuggestionError } from "@recount/app-ui/host";
import {
  ConfigProvider,
  Context,
  DateTime,
  Duration,
  Effect,
  FileSystem,
  Layer,
  Predicate,
} from "effect";
import { ChildProcessSpawner } from "effect/process";

import { RecorderConnection } from "../../../shared/recorder-connection/client.ts";
import { acquireAppleWorkClassifier } from "./apple-work-classifier.ts";
import { WorkSuggestionGeneration } from "./ports.ts";
import { generateWorkSuggestions } from "./work-suggestion-generation.ts";

/** Captured frames reach Screenpipe's database a few seconds after their timestamp. */
const evidenceSettleMargin = Duration.seconds(30);

/** Local generation adapter; each run owns its classifier and evidence snapshot. */
export const workSuggestionGenerationLocalLayer = (classifierPath: string) =>
  Layer.effect(
    WorkSuggestionGeneration,
    Effect.gen(function* () {
      const recorder = yield* RecorderConnection;

      const classifierContext = (yield* Effect.context<
        FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner
      >()).pipe(
        Context.pick(
          FileSystem.FileSystem,
          ChildProcessSpawner.ChildProcessSpawner,
          ConfigProvider.ConfigProvider
        )
      );

      return WorkSuggestionGeneration.of({
        generate: (request, reportProgress) =>
          Effect.gen(function* () {
            const classifier = yield* acquireAppleWorkClassifier(
              classifierPath
            ).pipe(Effect.provideContext(classifierContext));

            return yield* generateWorkSuggestions(request, {
              readEvidence: () =>
                Effect.gen(function* () {
                  // Freeze today's snapshot at run start; never infer the future tail of a day.
                  // Stop short of now so frames still being written cannot change the read.
                  const end = Math.min(
                    request.end,
                    DateTime.toEpochMillis(yield* DateTime.now) -
                      Duration.toMillis(evidenceSettleMargin)
                  );

                  if (end <= request.start) {
                    return {
                      start: request.start,
                      end: request.start,
                      observations: [],
                    };
                  }

                  return yield* recorder
                    .getRecordedActivityEvidence({
                      query: { start: request.start, end },
                    })
                    .pipe(
                      Effect.mapError((error) => {
                        if (
                          Predicate.isTagged(
                            error,
                            "desktop/RecordedActivityEvidenceError"
                          )
                        ) {
                          return new WorkSuggestionError({
                            reason: error.reason,
                          });
                        }

                        return new WorkSuggestionError({
                          reason: "historyUnavailable",
                        });
                      })
                    );
                }),
              classify: (candidate, scope) =>
                classifier.classify(candidate, scope),
              reportProgress,
            });
          }).pipe(Effect.scoped),
      });
    })
  );
