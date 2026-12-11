import { WorkspaceId } from "@recount/kernel";
import type * as TimeRange from "@recount/kernel/time-range";
import {
  Context,
  DateTime,
  Duration,
  Effect,
  Layer,
  Path,
  Schema,
} from "effect";

import { makeJsonDocument } from "../json-document.ts";
import {
  emptyWorkSuggestionTimeline,
  WorkSuggestionTimeline,
} from "./work-suggestion-timeline.ts";

/** The store keeps suggestions no longer than the local recording history that they come from. */
const retention = Duration.days(14);

interface WorkSuggestionStoreShape {
  readonly get: (
    workspaceId: WorkspaceId
  ) => Effect.Effect<WorkSuggestionTimeline>;
  readonly update: (
    workspaceId: WorkspaceId,
    update: (timeline: WorkSuggestionTimeline) => WorkSuggestionTimeline
  ) => Effect.Effect<WorkSuggestionTimeline>;
  readonly deleteExpired: (now: DateTime.Utc) => Effect.Effect<void>;
}

/**
 * Updates are serialized, so the interface and background generation never overwrite the decisions
 * of each other.
 */
export class WorkSuggestionStore extends Context.Service<
  WorkSuggestionStore,
  WorkSuggestionStoreShape
>()("@recount/desktop/WorkSuggestionStore") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      WorkSuggestionStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;

        const document = yield* makeJsonDocument({
          schema: Schema.Record(WorkspaceId, WorkSuggestionTimeline),
          filePath: path.join(directory, "suggestions.json"),
          initial: {},
        });

        return WorkSuggestionStore.of({
          get: (workspaceId) =>
            document.get.pipe(
              Effect.map(
                (timelines) =>
                  timelines[workspaceId] ?? emptyWorkSuggestionTimeline
              )
            ),
          update: (workspaceId, update) =>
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
              ),
          deleteExpired: (now) => {
            const keepFrom = DateTime.subtractDuration(now, retention);

            const isKept = (range: TimeRange.TimeRange) =>
              DateTime.isGreaterThanOrEqualTo(range.end, keepFrom);

            return document
              .update((timelines) =>
                Object.fromEntries(
                  Object.entries(timelines).map(([workspaceId, timeline]) => [
                    workspaceId,
                    {
                      covered: timeline.covered.filter(isKept),
                      suggestions: timeline.suggestions.filter(({ interval }) =>
                        isKept(interval)
                      ),
                    },
                  ])
                )
              )
              .pipe(Effect.asVoid);
          },
        });
      })
    );
}
