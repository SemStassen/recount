import { WorkSuggestionError } from "@recount/app-ui/host";
import {
  ConfigProvider,
  Context,
  DateTime,
  Effect,
  FileSystem,
  Layer,
  Path,
  Predicate,
} from "effect";
import { FetchHttpClient } from "effect/http";
import { ChildProcessSpawner } from "effect/process";
import { app, ipcMain } from "electron";

import { recorderDataDirectory } from "../../shared/paths.ts";
import { RecorderConnection } from "../../shared/recorder-connection/client.ts";
import { MainWindow } from "./main-window.ts";
import { ApplicationIpcLayer } from "./register-ipc.ts";
import { acquireAppleWorkClassifier } from "./work-suggestions/apple-work-classifier.ts";
import { WorkSuggestionGeneration } from "./work-suggestions/ports.ts";
import { generateWorkSuggestions } from "./work-suggestions/work-suggestion-generation.ts";
import { WorkSuggestionHost } from "./work-suggestions/work-suggestion-host.ts";

export const ApplicationLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = yield* recorderDataDirectory(app.getPath("appData"));

    const classifierPath = app.isPackaged
      ? path.join(
          process.resourcesPath,
          "work-classifier",
          "recount-work-classifier"
        )
      : path.join(
          app.getAppPath(),
          "resources",
          "work-classifier",
          "recount-work-classifier"
        );

    const workSuggestionGenerationLayer = Layer.effect(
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
                    const end = Math.min(
                      request.end,
                      DateTime.toEpochMillis(yield* DateTime.now)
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

    return ApplicationIpcLayer(ipcMain).pipe(
      Layer.provide(
        WorkSuggestionHost.layer.pipe(
          Layer.provide(workSuggestionGenerationLayer)
        )
      ),
      Layer.provideMerge(MainWindow.layer),
      Layer.provideMerge(RecorderConnection.layer(dataDirectory))
    );
  })
).pipe(Layer.provide(FetchHttpClient.layer));
