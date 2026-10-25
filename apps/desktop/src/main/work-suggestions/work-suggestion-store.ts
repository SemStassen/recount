import { WorkSuggestionError } from "@recount/app-ui/host";
import { WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer, Path, Schema } from "effect";

import { jsonDocument } from "../json-file.ts";
import {
  emptyWorkSuggestionTimeline,
  WorkSuggestionTimeline,
} from "./work-suggestion-timeline.ts";

/** Kept no longer than the local recording history the suggestions were read from. */
const RETENTION_MILLIS = 14 * 24 * 60 * 60_000;

const failed = <A, E>(effect: Effect.Effect<A, E>) =>
  effect.pipe(
    Effect.tapError((cause) =>
      Effect.logError("[desktop] suggestion store failed.", cause)
    ),
    Effect.mapError(() => new WorkSuggestionError({ reason: "failed" }))
  );

/**
 * Every Workspace's suggestion timeline on this device, in one file. Updates are serialized so
 * the interface and background generation never overwrite each other's decisions.
 */
export class WorkSuggestionStore extends Context.Service<
  WorkSuggestionStore,
  {
    readonly read: (
      workspaceId: WorkspaceId
    ) => Effect.Effect<WorkSuggestionTimeline, WorkSuggestionError>;
    readonly update: (
      workspaceId: WorkspaceId,
      update: (timeline: WorkSuggestionTimeline) => WorkSuggestionTimeline
    ) => Effect.Effect<WorkSuggestionTimeline, WorkSuggestionError>;
    /** Removes everything older than the retention period. */
    readonly prune: (now: number) => Effect.Effect<void, WorkSuggestionError>;
  }
>()("@recount/desktop/WorkSuggestionStore") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      WorkSuggestionStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;

        const document = yield* jsonDocument(
          Schema.Record(WorkspaceId, WorkSuggestionTimeline),
          path.join(directory, "suggestions.json"),
          {}
        );

        return WorkSuggestionStore.of({
          read: (workspaceId) =>
            failed(
              document.get.pipe(
                Effect.map(
                  (timelines) =>
                    timelines[workspaceId] ?? emptyWorkSuggestionTimeline
                )
              )
            ),
          update: (workspaceId, update) =>
            failed(
              document
                .update((timelines) => ({
                  ...timelines,
                  [workspaceId]: update(
                    timelines[workspaceId] ?? emptyWorkSuggestionTimeline
                  ),
                }))
                .pipe(
                  Effect.map(
                    (timelines) =>
                      timelines[workspaceId] ?? emptyWorkSuggestionTimeline
                  )
                )
            ),
          prune: (now) =>
            failed(
              document.update((timelines) =>
                Object.fromEntries(
                  Object.entries(timelines).map(([workspaceId, timeline]) => [
                    workspaceId,
                    {
                      covered: timeline.covered.filter(
                        ({ end }) => end >= now - RETENTION_MILLIS
                      ),
                      suggestions: timeline.suggestions.filter(
                        ({ end }) => end >= now - RETENTION_MILLIS
                      ),
                    },
                  ])
                )
              )
            ).pipe(Effect.asVoid),
        });
      })
    );
}
