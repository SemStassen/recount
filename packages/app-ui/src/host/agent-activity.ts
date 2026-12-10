import {
  CalendarDate,
  ProjectId,
  SpendId,
  TimeRange,
  WorkspaceId,
} from "@recount/kernel";
import { Duration, Schema } from "effect";
import type { Effect } from "effect";

export const AgentProvider = Schema.Literals(["claude-code", "codex"]);

export type AgentProvider = typeof AgentProvider.Type;

export const agentProviderLabels = {
  "claude-code": "Claude Code",
  codex: "Codex",
} as const satisfies Record<AgentProvider, string>;

export const agentProviderVendors = {
  "claude-code": "Anthropic",
  codex: "OpenAI",
} as const satisfies Record<AgentProvider, string>;

export const AgentActivitySettings = Schema.Struct({
  enabled: Schema.Boolean,
});

export type AgentActivitySettings = typeof AgentActivitySettings.Type;

export const AgentRepository = Schema.Struct({
  repoKey: Schema.String,
  name: Schema.String,
  lastSeenAt: Schema.DateTimeUtc,
});

export type AgentRepository = typeof AgentRepository.Type;

export const AgentRepoMappingTarget = Schema.TaggedUnion({
  Project: { projectId: ProjectId },
  Ignored: {},
});

export type AgentRepoMappingTarget = typeof AgentRepoMappingTarget.Type;

const AgentRepoMapping = Schema.Struct({
  repoKey: Schema.String,
  target: AgentRepoMappingTarget,
});

export const AgentRepositoryList = Schema.Struct({
  repositories: Schema.Array(AgentRepository),
  mappings: Schema.Array(AgentRepoMapping),
});

export type AgentRepositoryList = typeof AgentRepositoryList.Type;

export const AgentRepoMappingUpdate = Schema.Struct({
  workspaceId: WorkspaceId,
  repoKey: Schema.String,
  target: Schema.NullOr(AgentRepoMappingTarget),
});

export type AgentRepoMappingUpdate = typeof AgentRepoMappingUpdate.Type;

export const AgentTokenUsage = Schema.Struct({
  inputTokens: Schema.Finite,
  cachedInputTokens: Schema.Finite,
  cacheWriteTokens: Schema.Finite,
  outputTokens: Schema.Finite,
  totalTokens: Schema.Finite,
  unpricedTokens: Schema.Finite,
});

export type AgentTokenUsage = typeof AgentTokenUsage.Type;

export const AgentSessionSummary = Schema.Struct({
  sessionId: Schema.String,
  provider: AgentProvider,
  repoKey: Schema.String,
  repoName: Schema.String,
  startedAt: Schema.DateTimeUtc,
  endedAt: Schema.DateTimeUtc,
  activeDuration: Schema.Duration,
  activeIntervals: Schema.Array(TimeRange),
  tokens: AgentTokenUsage,
  estimatedListPriceUsd: Schema.NullOr(Schema.BigDecimal),
  hasUnpricedModels: Schema.Boolean,
});

export type AgentSessionSummary = typeof AgentSessionSummary.Type;

export const AgentSpendCandidate = Schema.Struct({
  workspaceDay: CalendarDate,
  repoKey: Schema.String,
  repoName: Schema.String,
  provider: AgentProvider,
  vendor: Schema.String,
  sessionCount: Schema.Finite,
  activeDuration: Schema.Duration,
  tokens: AgentTokenUsage,
  estimatedListPriceUsd: Schema.NullOr(Schema.BigDecimal),
  hasUnpricedModels: Schema.Boolean,
  eventIds: Schema.Array(Schema.String),
  confirmedEventCount: Schema.Finite,
});

export type AgentSpendCandidate = typeof AgentSpendCandidate.Type;

export const AgentActivityRangeRequest = Schema.Struct({
  workspaceId: WorkspaceId,
  range: TimeRange,
  workspaceTimeZone: Schema.TimeZoneFromString,
  activeSpendIds: Schema.NullOr(Schema.Array(SpendId)),
});

export type AgentActivityRangeRequest = typeof AgentActivityRangeRequest.Type;

export const AgentActivityRangeSummary = Schema.Struct({
  enabled: Schema.Boolean,
  range: TimeRange,
  repositories: Schema.Array(AgentRepository),
  mappings: Schema.Array(AgentRepoMapping),
  sessions: Schema.Array(AgentSessionSummary),
  spendCandidates: Schema.Array(AgentSpendCandidate),
  totalActiveDuration: Schema.Duration,
});

export type AgentActivityRangeSummary = typeof AgentActivityRangeSummary.Type;

export const AgentConfirmedSpendRecord = Schema.Struct({
  workspaceId: WorkspaceId,
  workspaceDay: CalendarDate,
  repoKey: Schema.String,
  provider: AgentProvider,
  eventIds: Schema.Array(Schema.String),
  spendId: SpendId,
});

export type AgentConfirmedSpendRecord = typeof AgentConfirmedSpendRecord.Type;

export const AgentReleaseSpendRecord = Schema.Struct({
  workspaceId: WorkspaceId,
  spendId: SpendId,
});

export type AgentReleaseSpendRecord = typeof AgentReleaseSpendRecord.Type;

export function unionActiveDuration(
  intervals: ReadonlyArray<TimeRange>
): Duration.Duration {
  if (intervals.length === 0) {
    return Duration.zero;
  }

  const sorted = [...intervals].toSorted(
    (left, right) =>
      left.start.epochMilliseconds - right.start.epochMilliseconds
  );

  const [first, ...rest] = sorted;

  if (first === undefined) {
    return Duration.zero;
  }

  let totalMillis = 0;
  let currentStart = first.start.epochMilliseconds;
  let currentEnd = first.end.epochMilliseconds;

  for (const interval of rest) {
    const start = interval.start.epochMilliseconds;
    const end = interval.end.epochMilliseconds;

    if (start <= currentEnd) {
      if (end > currentEnd) {
        currentEnd = end;
      }
    } else {
      totalMillis += Math.max(0, currentEnd - currentStart);
      currentStart = start;
      currentEnd = end;
    }
  }

  totalMillis += Math.max(0, currentEnd - currentStart);

  return Duration.millis(totalMillis);
}

export interface AgentActivity {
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
  readonly onChanged: (listener: () => void) => () => void;
}
