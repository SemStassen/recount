import {
  ReviewedWorkSuggestion,
  WorkSuggestionError,
} from "@recount/app-ui/host";
import { WorkspaceId } from "@recount/kernel";
import {
  Context,
  DateTime,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Schema,
  Semaphore,
  Struct,
} from "effect";

import { jsonFile } from "../json-file.ts";
import {
  emptyWorkSuggestionTimeline,
  WorkSuggestionTimeline,
} from "./work-suggestion-timeline.ts";
import type { Interval } from "./work-suggestion-timeline.ts";

const TimelineState = WorkSuggestionTimeline.mapFields(
  Struct.omit(["suggestions"])
);

const stateFile = jsonFile(TimelineState);

const suggestionsFile = jsonFile(Schema.Array(ReviewedWorkSuggestion));

const DAY_MILLIS = 24 * 60 * 60_000;

/** Evidence is kept no longer than the local recording history it was read from. */
const RETENTION_MILLIS = 14 * DAY_MILLIS;

const filedDate = (start: number) =>
  DateTime.formatIsoDateUtc(DateTime.makeUnsafe(start));

/**
 * The UTC dates whose files may hold suggestions overlapping `range`. A suggestion is filed
 * under the UTC date it starts on and lasts less than a day, so the date before is read too.
 */
function filedDates(range: Interval) {
  const dates: Array<string> = [];

  for (
    let day = Math.floor(range.start / DAY_MILLIS) * DAY_MILLIS - DAY_MILLIS;
    day < range.end;
    day += DAY_MILLIS
  ) {
    dates.push(filedDate(day));
  }

  return dates;
}

/** Suggestions grouped by the file each belongs in, one entry per file `range` may hold. */
function fileByDate(
  range: Interval,
  suggestions: ReadonlyArray<ReviewedWorkSuggestion>
) {
  const byDate = new Map<string, Array<ReviewedWorkSuggestion>>(
    filedDates(range).map((date) => [date, []])
  );

  for (const suggestion of suggestions) {
    const filed = byDate.get(filedDate(suggestion.start));

    if (filed === undefined) {
      // A defect: writing here would replace a file that was never read.
      throw new Error("A suggestion update reached outside its range.");
    }

    filed.push(suggestion);
  }

  return byDate;
}

const failed = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.tapError((cause) =>
      Effect.logError("[desktop] suggestion store failed.", cause)
    ),
    Effect.mapError(() => new WorkSuggestionError({ reason: "failed" }))
  );

/**
 * Each Workspace's suggestion timeline on this device: one state file, and suggestions filed by
 * the UTC date they start on, so reading a day touches only a few files. Updates are serialized
 * so the interface and background generation never overwrite each other's decisions.
 */
export class WorkSuggestionStore extends Context.Service<
  WorkSuggestionStore,
  {
    /** The timeline with every suggestion overlapping `range`; others may be left out. */
    readonly read: (
      workspaceId: WorkspaceId,
      range: Interval
    ) => Effect.Effect<WorkSuggestionTimeline, WorkSuggestionError>;
    /** `update` may change only suggestions overlapping `range`, and add ones within it. */
    readonly update: (
      workspaceId: WorkspaceId,
      range: Interval,
      update: (timeline: WorkSuggestionTimeline) => WorkSuggestionTimeline
    ) => Effect.Effect<WorkSuggestionTimeline, WorkSuggestionError>;
    readonly listReviewLogs: Effect.Effect<
      ReadonlyArray<{
        readonly workspaceId: WorkspaceId;
        readonly reviewLog: WorkSuggestionTimeline["reviewLog"];
      }>,
      WorkSuggestionError
    >;
    /** Removes everything older than the retention period. */
    readonly prune: (now: number) => Effect.Effect<void, WorkSuggestionError>;
  }
>()("@recount/desktop/WorkSuggestionStore") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      WorkSuggestionStore,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const writes = yield* Semaphore.make(1);

        const services = yield* Effect.context<
          FileSystem.FileSystem | Path.Path
        >();

        const statePath = (workspaceId: string) =>
          path.join(directory, workspaceId, "timeline.json");

        const suggestionsDirectory = (workspaceId: string) =>
          path.join(directory, workspaceId, "suggestions");

        const suggestionsPath = (workspaceId: string, date: string) =>
          path.join(suggestionsDirectory(workspaceId), `${date}.json`);

        const read = (workspaceId: WorkspaceId, range: Interval) =>
          Effect.gen(function* () {
            const state = yield* stateFile.read(statePath(workspaceId));
            const suggestions: Array<ReviewedWorkSuggestion> = [];

            for (const date of filedDates(range)) {
              suggestions.push(
                ...((yield* suggestionsFile.read(
                  suggestionsPath(workspaceId, date)
                )) ?? [])
              );
            }

            return {
              ...(state ?? emptyWorkSuggestionTimeline),
              suggestions: suggestions.toSorted((a, b) => a.start - b.start),
            };
          }).pipe(Effect.provideContext(services));

        const write = (
          workspaceId: WorkspaceId,
          range: Interval,
          timeline: WorkSuggestionTimeline
        ) =>
          Effect.gen(function* () {
            const byDate = fileByDate(range, timeline.suggestions);

            for (const [date, suggestions] of byDate) {
              const filePath = suggestionsPath(workspaceId, date);

              yield* suggestions.length === 0
                ? fs.remove(filePath, { force: true })
                : suggestionsFile.write(filePath, suggestions);
            }

            yield* stateFile.write(
              statePath(workspaceId),
              Struct.omit(timeline, ["suggestions"])
            );
          }).pipe(Effect.provideContext(services));

        const workspaceIds = Effect.gen(function* () {
          if (!(yield* fs.exists(directory))) {
            return [];
          }

          return (yield* fs.readDirectory(directory)).flatMap((name) =>
            Option.toArray(Schema.decodeOption(WorkspaceId)(name))
          );
        });

        const listReviewLogs = Effect.gen(function* () {
          const logs: Array<{
            workspaceId: WorkspaceId;
            reviewLog: WorkSuggestionTimeline["reviewLog"];
          }> = [];

          for (const workspaceId of yield* workspaceIds) {
            const state = yield* stateFile.read(statePath(workspaceId));

            if (state !== null) {
              logs.push({ workspaceId, reviewLog: state.reviewLog });
            }
          }

          return logs;
        }).pipe(Effect.provideContext(services));

        const prune = (now: number) =>
          Effect.gen(function* () {
            const cutoff = now - RETENTION_MILLIS;

            for (const workspaceId of yield* workspaceIds) {
              const filed = suggestionsDirectory(workspaceId);

              if (yield* fs.exists(filed)) {
                for (const file of yield* fs.readDirectory(filed)) {
                  const dayStart = Date.parse(path.basename(file, ".json"));

                  if (dayStart + DAY_MILLIS < cutoff) {
                    yield* fs.remove(path.join(filed, file));
                  }
                }
              }

              const state = yield* stateFile.read(statePath(workspaceId));

              if (state !== null) {
                yield* stateFile.write(statePath(workspaceId), {
                  covered: state.covered.filter(({ end }) => end >= cutoff),
                  retry: state.retry,
                  unclassified: state.unclassified.filter(
                    ({ end }) => end >= cutoff
                  ),
                  reviewLog: state.reviewLog.filter(({ at }) => at >= cutoff),
                });
              }
            }
          }).pipe(Effect.provideContext(services));

        return WorkSuggestionStore.of({
          read: (workspaceId, range) => failed(read(workspaceId, range)),
          update: (workspaceId, range, update) =>
            failed(
              writes.withPermit(
                Effect.gen(function* () {
                  const timeline = update(yield* read(workspaceId, range));

                  yield* write(workspaceId, range, timeline);

                  return timeline;
                })
              )
            ),
          listReviewLogs: failed(listReviewLogs),
          prune: (now) => failed(writes.withPermit(prune(now))),
        });
      })
    );
}
