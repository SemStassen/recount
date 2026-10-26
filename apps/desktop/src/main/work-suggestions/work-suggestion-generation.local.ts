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

import { Recorder } from "../recorder/recorder.ts";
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
      const recorder = yield* Recorder;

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
          generateWorkSuggestions(request, {
            readEvidence: () =>
              Effect.gen(function* () {
                // Freeze the snapshot of today when the run starts. Never infer the future end of a
                // day. Stop before now, so frames that the engine still writes cannot change the
                // read.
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
                  .getRecordedActivityEvidence({ start: request.start, end })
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
            acquireClassifier: acquireAppleWorkClassifier(classifierPath).pipe(
              Effect.provideContext(classifierContext)
            ),
            reportProgress,
          }).pipe(Effect.scoped),
      });
    })
  );
