import {
  agentProviderVendors,
  unionActiveDuration,
} from "@recount/app-ui/host";
import type {
  AgentActivityRangeRequest,
  AgentActivityRangeSummary,
  AgentActivitySettings,
  AgentConfirmedSpendRecord,
  AgentProvider,
  AgentReleaseSpendRecord,
  AgentRepoMappingUpdate,
  AgentRepository,
  AgentRepositoryList,
  AgentSessionSummary,
  AgentSpendCandidate,
  AgentTokenUsage,
} from "@recount/app-ui/host";
import { CalendarDate, timeRangeContains } from "@recount/kernel";
import type { SpendId, TimeRange, WorkspaceId } from "@recount/kernel";
import {
  BigDecimal,
  Context,
  DateTime,
  Duration,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Semaphore,
} from "effect";

import { computeSessionActivityTiming } from "./active-duration.ts";
import {
  AgentActivityStore,
  workspaceMappingsFromState,
} from "./agent-activity-store.ts";
import type { StoredSpendConfirmation } from "./agent-activity-store.ts";
import { parseClaudeCodeSessionContent } from "./claude-code-parser.ts";
import { parseCodexSessionContent } from "./codex-parser.ts";
import { resolveGitRepository } from "./git-repository.ts";
import type { ResolvedGitRepository } from "./git-repository.ts";
import type { ParsedAgentUsageEvent } from "./parsed-event.ts";
import { estimateEventListPriceUsd } from "./pricing.ts";

interface CachedFileParse {
  readonly mtimeMillis: number;
  readonly size: bigint;
  readonly events: ReadonlyArray<ParsedAgentUsageEvent>;
}

interface DiscoveredLogFile {
  readonly filePath: string;
  readonly provider: AgentProvider;
  readonly mtimeMillis: number;
  readonly size: bigint;
}

export interface AgentActivitySources {
  readonly claudeProjectsDirectory: string;
  readonly codexSessionsDirectory: string;
  readonly codexArchivedSessionsDirectory?: string;
}

const mtimeLookbackBufferMillis = Duration.toMillis(Duration.hours(48));
const repositoryDiscoveryWindowMillis = Duration.toMillis(Duration.days(30));
const maxFileCacheEntries = 2000;

function accumulateTokens(events: ReadonlyArray<ParsedAgentUsageEvent>) {
  let inputTokens = 0;
  let cachedInputTokens = 0;
  let cacheWriteTokens = 0;
  let outputTokens = 0;
  let unpricedTokens = 0;
  let hasUnpricedModels = false;
  let hasPricedEvent = false;
  let estimatedTotal = BigDecimal.fromBigInt(0n);

  for (const event of events) {
    const eventCacheWrite = event.cacheWrite5mTokens + event.cacheWrite1hTokens;

    const eventTotal =
      event.inputTokens +
      event.cachedInputTokens +
      eventCacheWrite +
      event.outputTokens;

    inputTokens += event.inputTokens;
    cachedInputTokens += event.cachedInputTokens;
    cacheWriteTokens += eventCacheWrite;
    outputTokens += event.outputTokens;

    const eventCost = estimateEventListPriceUsd(event);

    if (eventCost === null) {
      hasUnpricedModels = true;
      unpricedTokens += eventTotal;
    } else {
      hasPricedEvent = true;
      estimatedTotal = BigDecimal.sum(estimatedTotal, eventCost);
    }
  }

  const tokens: AgentTokenUsage = {
    inputTokens,
    cachedInputTokens,
    cacheWriteTokens,
    outputTokens,
    totalTokens:
      inputTokens + cachedInputTokens + cacheWriteTokens + outputTokens,
    unpricedTokens,
  };

  return {
    tokens,
    estimatedListPriceUsd: hasPricedEvent
      ? BigDecimal.normalize(estimatedTotal)
      : null,
    hasUnpricedModels,
  };
}

function statModificationMillis(
  stat: FileSystem.File.Info
): number | undefined {
  return Option.map(stat.mtime, (date) => date.getTime()).pipe(
    Option.getOrUndefined
  );
}

function canPruneCodexDateDirectory(
  segments: ReadonlyArray<string>,
  minMtimeMillis: number
): boolean {
  const [yearPart, monthPart, dayPart] = segments;

  if (yearPart === undefined || !/^\d{4}$/u.test(yearPart)) {
    return false;
  }

  const year = Number(yearPart);

  if (monthPart === undefined) {
    return Date.UTC(year + 1, 0, 1) < minMtimeMillis;
  }

  if (!/^\d{2}$/u.test(monthPart)) {
    return false;
  }

  const month = Number(monthPart);

  if (dayPart === undefined) {
    return Date.UTC(year, month, 1) < minMtimeMillis;
  }

  if (!/^\d{2}$/u.test(dayPart)) {
    return false;
  }

  const day = Number(dayPart);

  return Date.UTC(year, month - 1, day + 2) < minMtimeMillis;
}

const collectLogFiles = Effect.fnUntraced(function* (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  directory: string,
  provider: AgentProvider,
  minMtimeMillis: number,
  maxDepth: number
) {
  const discovered: Array<DiscoveredLogFile> = [];
  const emptyEntries: ReadonlyArray<string> = [];

  const walk = Effect.fnUntraced(function* (
    currentDirectory: string,
    depth: number,
    relativeSegments: ReadonlyArray<string>
  ): Effect.fn.Return<void> {
    if (depth > maxDepth) {
      return;
    }

    const entries = yield* fileSystem
      .readDirectory(currentDirectory)
      .pipe(Effect.orElseSucceed(() => emptyEntries));

    for (const entry of entries) {
      const entryPath = path.join(currentDirectory, entry);

      const stat = yield* fileSystem
        .stat(entryPath)
        .pipe(Effect.orElseSucceed(() => null));

      if (stat === null) {
        continue;
      }

      if (stat.type === "Directory") {
        const nextSegments = [...relativeSegments, entry];

        if (
          provider === "codex" &&
          canPruneCodexDateDirectory(nextSegments, minMtimeMillis)
        ) {
          continue;
        }

        yield* walk(entryPath, depth + 1, nextSegments);
        continue;
      }

      if (stat.type !== "File" || !entry.endsWith(".jsonl")) {
        continue;
      }

      if (provider === "codex" && !entry.startsWith("rollout-")) {
        continue;
      }

      const mtimeMillis = statModificationMillis(stat);

      if (mtimeMillis !== undefined && mtimeMillis < minMtimeMillis) {
        continue;
      }

      discovered.push({
        filePath: entryPath,
        provider,
        mtimeMillis: mtimeMillis ?? 0,
        size: stat.size,
      });
    }
  });

  yield* walk(directory, 0, []);

  return discovered;
});

function sortRepositories(
  repositories: ReadonlyArray<AgentRepository>
): ReadonlyArray<AgentRepository> {
  return [...repositories].toSorted((left, right) => {
    const bySeen =
      right.lastSeenAt.epochMilliseconds - left.lastSeenAt.epochMilliseconds;

    return bySeen === 0 ? left.name.localeCompare(right.name) : bySeen;
  });
}

interface AttributedEvent extends ParsedAgentUsageEvent {
  readonly repoKey: string;
  readonly repoName: string;
}

function timingIntervalsByIdentity(
  events: ReadonlyArray<AttributedEvent>,
  bounds?: TimeRange
): ReadonlyArray<TimeRange> {
  const byIdentity = new Map<string, Array<DateTime.Utc>>();

  for (const event of events) {
    const key = `${event.provider}:${event.timingKey}`;
    const list = byIdentity.get(key);

    if (list === undefined) {
      byIdentity.set(key, [event.at]);
    } else {
      list.push(event.at);
    }
  }

  const intervals: Array<TimeRange> = [];

  for (const timestamps of byIdentity.values()) {
    const timing = computeSessionActivityTiming(timestamps, bounds);

    for (const interval of timing.activeIntervals) {
      intervals.push(interval);
    }
  }

  return intervals;
}

function buildSessionSummaries(
  events: ReadonlyArray<AttributedEvent>,
  bounds: TimeRange
): ReadonlyArray<AgentSessionSummary> {
  const grouped = new Map<string, Array<AttributedEvent>>();

  for (const event of events) {
    const key = `${event.provider}:${event.sessionId}:${event.repoKey}`;
    const list = grouped.get(key);

    if (list === undefined) {
      grouped.set(key, [event]);
    } else {
      list.push(event);
    }
  }

  const sessions: Array<AgentSessionSummary> = [];

  for (const sessionEvents of grouped.values()) {
    const sorted = [...sessionEvents].toSorted(
      (left, right) => left.at.epochMilliseconds - right.at.epochMilliseconds
    );

    const [first] = sorted;
    const last = sorted.at(-1);

    if (first === undefined || last === undefined) {
      continue;
    }

    const activeIntervals = timingIntervalsByIdentity(sorted, bounds);
    const activeDuration = unionActiveDuration(activeIntervals);
    const totals = accumulateTokens(sorted);

    sessions.push({
      sessionId: first.sessionId,
      provider: first.provider,
      repoKey: first.repoKey,
      repoName: first.repoName,
      startedAt: first.at,
      endedAt: last.at,
      activeDuration,
      activeIntervals,
      tokens: totals.tokens,
      estimatedListPriceUsd: totals.estimatedListPriceUsd,
      hasUnpricedModels: totals.hasUnpricedModels,
    });
  }

  return sessions.toSorted(
    (left, right) =>
      right.endedAt.epochMilliseconds - left.endedAt.epochMilliseconds
  );
}

function workspaceDayRange(
  workspaceDay: CalendarDate,
  workspaceTimeZone: DateTime.TimeZone
): TimeRange {
  const start = DateTime.makeZonedUnsafe(`${workspaceDay}T00:00:00`, {
    timeZone: workspaceTimeZone,
    adjustForTimeZone: true,
  });

  const end = DateTime.startOf(DateTime.add(start, { days: 1 }), "day");

  return {
    start: DateTime.toUtc(start),
    end: DateTime.toUtc(end),
  };
}

function buildSpendCandidates({
  events,
  workspaceTimeZone,
  confirmations,
  activeSpendIds,
}: {
  readonly events: ReadonlyArray<AttributedEvent>;
  readonly workspaceTimeZone: DateTime.TimeZone;
  readonly confirmations: ReadonlyArray<StoredSpendConfirmation>;
  readonly activeSpendIds: ReadonlyArray<SpendId> | null;
}): ReadonlyArray<AgentSpendCandidate> {
  const activeSpendSet =
    activeSpendIds === null ? null : new Set<SpendId>(activeSpendIds);

  const activeConfirmations =
    activeSpendSet === null
      ? confirmations
      : confirmations.filter(({ spendId }) => activeSpendSet.has(spendId));

  const confirmedEventIdsInWorkspace = new Set(
    activeConfirmations.flatMap(({ eventIds }) => eventIds)
  );

  const grouped = new Map<
    string,
    {
      readonly workspaceDay: CalendarDate;
      readonly repoKey: string;
      readonly repoName: string;
      readonly provider: AgentProvider;
      readonly events: Array<AttributedEvent>;
    }
  >();

  for (const event of events) {
    const workspaceDay = CalendarDate.make(
      DateTime.formatIsoDate(DateTime.setZone(event.at, workspaceTimeZone))
    );

    const key = `${workspaceDay}:${event.repoKey}:${event.provider}`;
    const existing = grouped.get(key);

    if (existing === undefined) {
      grouped.set(key, {
        workspaceDay,
        repoKey: event.repoKey,
        repoName: event.repoName,
        provider: event.provider,
        events: [event],
      });
    } else {
      existing.events.push(event);
    }
  }

  const candidates: Array<AgentSpendCandidate> = [];

  for (const bucket of grouped.values()) {
    const unconfirmedEvents = bucket.events.filter(
      ({ eventId }) => !confirmedEventIdsInWorkspace.has(eventId)
    );

    const confirmedEventCount = bucket.events.length - unconfirmedEvents.length;

    const dayBounds = workspaceDayRange(bucket.workspaceDay, workspaceTimeZone);

    const activeDuration = unionActiveDuration(
      timingIntervalsByIdentity(unconfirmedEvents, dayBounds)
    );

    const totals = accumulateTokens(unconfirmedEvents);

    const sessionCount = new Set(
      unconfirmedEvents.map(({ sessionId }) => sessionId)
    ).size;

    candidates.push({
      workspaceDay: bucket.workspaceDay,
      repoKey: bucket.repoKey,
      repoName: bucket.repoName,
      provider: bucket.provider,
      vendor: agentProviderVendors[bucket.provider],
      sessionCount,
      activeDuration,
      tokens: totals.tokens,
      estimatedListPriceUsd: totals.estimatedListPriceUsd,
      hasUnpricedModels: totals.hasUnpricedModels,
      eventIds: unconfirmedEvents.map(({ eventId }) => eventId),
      confirmedEventCount,
    });
  }

  return candidates.toSorted((left, right) => {
    const byDay = right.workspaceDay.localeCompare(left.workspaceDay);

    if (byDay !== 0) {
      return byDay;
    }

    const byRepo = left.repoName.localeCompare(right.repoName);

    return byRepo === 0 ? left.provider.localeCompare(right.provider) : byRepo;
  });
}

interface AgentActivityServiceShape {
  readonly getSettings: Effect.Effect<AgentActivitySettings>;
  readonly setSettings: (
    settings: AgentActivitySettings
  ) => Effect.Effect<AgentActivitySettings>;
  readonly listRepositories: (
    workspaceId: WorkspaceId
  ) => Effect.Effect<AgentRepositoryList>;
  readonly setRepositoryMapping: (
    update: AgentRepoMappingUpdate
  ) => Effect.Effect<void>;
  readonly getRangeSummary: (
    request: AgentActivityRangeRequest
  ) => Effect.Effect<AgentActivityRangeSummary>;
  readonly recordConfirmedSpend: (
    record: AgentConfirmedSpendRecord
  ) => Effect.Effect<void>;
  readonly releaseConfirmedSpend: (
    record: AgentReleaseSpendRecord
  ) => Effect.Effect<void>;
}

export class AgentActivityService extends Context.Service<
  AgentActivityService,
  AgentActivityServiceShape
>()("@recount/desktop/AgentActivityService") {
  static readonly layer = (
    sources: AgentActivitySources,
    onChanged?: () => void
  ) =>
    Layer.effect(
      AgentActivityService,
      Effect.gen(function* () {
        const agentActivityStore = yield* AgentActivityStore;
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const fileCache = new Map<string, CachedFileParse>();
        const scanLock = yield* Semaphore.make(1);

        const parseFileCached = Effect.fnUntraced(function* (
          file: DiscoveredLogFile
        ) {
          const cached = fileCache.get(file.filePath);

          if (
            cached !== undefined &&
            cached.mtimeMillis === file.mtimeMillis &&
            cached.size === file.size
          ) {
            return cached.events;
          }

          const content = yield* fileSystem
            .readFileString(file.filePath)
            .pipe(Effect.orElseSucceed(() => null));

          if (content === null) {
            const emptyEvents: ReadonlyArray<ParsedAgentUsageEvent> = [];

            return emptyEvents;
          }

          const events =
            file.provider === "claude-code"
              ? parseClaudeCodeSessionContent(content, file.filePath)
              : parseCodexSessionContent(content, file.filePath);

          if (fileCache.size >= maxFileCacheEntries) {
            const oldestKey = fileCache.keys().next().value;

            if (oldestKey !== undefined) {
              fileCache.delete(oldestKey);
            }
          }

          fileCache.set(file.filePath, {
            mtimeMillis: file.mtimeMillis,
            size: file.size,
            events,
          });

          return events;
        });

        const loadAttributedEvents = (minMtimeMillis: number) =>
          scanLock.withPermit(
            Effect.gen(function* () {
              const state = yield* agentActivityStore.get;

              const codexDirectories =
                sources.codexArchivedSessionsDirectory === undefined
                  ? [sources.codexSessionsDirectory]
                  : [
                      sources.codexSessionsDirectory,
                      sources.codexArchivedSessionsDirectory,
                    ];

              const [claudeFiles, ...codexFileGroups] = yield* Effect.all(
                [
                  collectLogFiles(
                    fileSystem,
                    path,
                    sources.claudeProjectsDirectory,
                    "claude-code",
                    minMtimeMillis,
                    3
                  ),
                  ...codexDirectories.map((directory) =>
                    collectLogFiles(
                      fileSystem,
                      path,
                      directory,
                      "codex",
                      minMtimeMillis,
                      4
                    )
                  ),
                ],
                { concurrency: 3 }
              );

              const dedupedEvents = new Map<string, ParsedAgentUsageEvent>();

              for (const file of [...claudeFiles, ...codexFileGroups.flat()]) {
                const events = yield* parseFileCached(file);

                for (const event of events) {
                  dedupedEvents.set(event.eventId, event);
                }
              }

              const resolvedByCwd = new Map<string, ResolvedGitRepository>();
              const newCwdEntries: Record<string, ResolvedGitRepository> = {};
              const latestSeenByRepo = new Map<string, AgentRepository>();

              const attributed: Array<AttributedEvent> = [];

              for (const event of dedupedEvents.values()) {
                let resolved = resolvedByCwd.get(event.cwd);

                if (resolved === undefined) {
                  const lookup = yield* resolveGitRepository(
                    event.cwd,
                    state.cwdCache
                  ).pipe(
                    Effect.provideService(FileSystem.FileSystem, fileSystem),
                    Effect.provideService(Path.Path, path)
                  );

                  resolved = lookup.repository;
                  resolvedByCwd.set(event.cwd, resolved);

                  if (lookup.discoveredOnDisk) {
                    newCwdEntries[lookup.cwdHashKey] = resolved;
                  }
                }

                const existingSeen = latestSeenByRepo.get(resolved.repoKey);

                if (
                  existingSeen === undefined ||
                  event.at.epochMilliseconds >
                    existingSeen.lastSeenAt.epochMilliseconds
                ) {
                  latestSeenByRepo.set(resolved.repoKey, {
                    repoKey: resolved.repoKey,
                    name: resolved.name,
                    lastSeenAt: event.at,
                  });
                }

                attributed.push({
                  ...event,
                  repoKey: resolved.repoKey,
                  repoName: resolved.name,
                });
              }

              if (
                Object.keys(newCwdEntries).length > 0 ||
                latestSeenByRepo.size > 0
              ) {
                yield* agentActivityStore.recordDiscoveredRepositories({
                  cwdEntries: newCwdEntries,
                  repositories: [...latestSeenByRepo.values()],
                });
              }

              const updatedState = yield* agentActivityStore.get;

              return {
                state: updatedState,
                events: attributed,
              };
            })
          );

        return AgentActivityService.of({
          getSettings: agentActivityStore.getSettings,
          setSettings: Effect.fn("AgentActivityService.setSettings")(
            function* (settings) {
              const saved = yield* agentActivityStore.setSettings(settings);
              onChanged?.();

              return saved;
            }
          ),
          listRepositories: Effect.fn("AgentActivityService.listRepositories")(
            function* (workspaceId) {
              const current = yield* agentActivityStore.get;

              if (!current.settings.enabled) {
                return {
                  repositories: [],
                  mappings: [],
                };
              }

              const cutoffMillis =
                (yield* DateTime.now).epochMilliseconds -
                repositoryDiscoveryWindowMillis;

              const { state } = yield* loadAttributedEvents(cutoffMillis);

              return {
                repositories: sortRepositories(
                  Object.values(state.repositories).filter(
                    ({ lastSeenAt }) =>
                      lastSeenAt.epochMilliseconds >= cutoffMillis
                  )
                ),
                mappings: workspaceMappingsFromState(state, workspaceId),
              };
            }
          ),
          setRepositoryMapping: Effect.fn(
            "AgentActivityService.setRepositoryMapping"
          )(function* (update) {
            yield* agentActivityStore.setRepositoryMapping(update);
            onChanged?.();
          }),
          getRangeSummary: Effect.fn("AgentActivityService.getRangeSummary")(
            function* (request) {
              const current = yield* agentActivityStore.get;

              if (!current.settings.enabled) {
                return {
                  enabled: false,
                  range: request.range,
                  repositories: [],
                  mappings: workspaceMappingsFromState(
                    current,
                    request.workspaceId
                  ),
                  sessions: [],
                  spendCandidates: [],
                  totalActiveDuration: Duration.zero,
                };
              }

              const minMtimeMillis =
                request.range.start.epochMilliseconds -
                mtimeLookbackBufferMillis;

              const { state, events } =
                yield* loadAttributedEvents(minMtimeMillis);

              const inRangeEvents = events.filter(({ at }) =>
                timeRangeContains(request.range, at)
              );

              const sessions = buildSessionSummaries(
                inRangeEvents,
                request.range
              );

              const totalActiveDuration = unionActiveDuration(
                sessions.flatMap(({ activeIntervals }) => activeIntervals)
              );

              const touchedWorkspaceDays = new Set(
                inRangeEvents.map(({ at }) =>
                  DateTime.formatIsoDate(
                    DateTime.setZone(at, request.workspaceTimeZone)
                  )
                )
              );

              const spendCandidateEvents = events.filter(({ at }) =>
                touchedWorkspaceDays.has(
                  DateTime.formatIsoDate(
                    DateTime.setZone(at, request.workspaceTimeZone)
                  )
                )
              );

              const confirmations =
                state.confirmationsByWorkspace[request.workspaceId] ?? [];

              const spendCandidates = buildSpendCandidates({
                events: spendCandidateEvents,
                workspaceTimeZone: request.workspaceTimeZone,
                confirmations,
                activeSpendIds: request.activeSpendIds,
              });

              const seenRepoKeys = new Set(
                inRangeEvents.map(({ repoKey }) => repoKey)
              );

              const repositories = sortRepositories(
                Object.values(state.repositories).filter(({ repoKey }) =>
                  seenRepoKeys.has(repoKey)
                )
              );

              return {
                enabled: true,
                range: request.range,
                repositories,
                mappings: workspaceMappingsFromState(
                  state,
                  request.workspaceId
                ),
                sessions,
                spendCandidates,
                totalActiveDuration,
              };
            }
          ),
          recordConfirmedSpend: Effect.fn(
            "AgentActivityService.recordConfirmedSpend"
          )(function* (record) {
            yield* agentActivityStore.recordConfirmedSpend(record);
            onChanged?.();
          }),
          releaseConfirmedSpend: Effect.fn(
            "AgentActivityService.releaseConfirmedSpend"
          )(function* (record) {
            yield* agentActivityStore.releaseConfirmedSpend(record);
            onChanged?.();
          }),
        });
      })
    );
}
