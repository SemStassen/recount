import {
  ActiveWorkspace,
  AgentActivityRangeRequest,
  AgentActivityRangeSummary,
  AgentActivitySettings,
  AgentConfirmedSpendRecord,
  AgentReleaseSpendRecord,
  AgentRepoMappingUpdate,
  AgentRepositoryList,
  DailyReviewSettings,
  RecordedActivityStatus,
  RecordedActivitySummary,
  WorkSuggestionDay,
  WorkSuggestionDayRange,
  WorkSuggestionRequest,
  WorkSuggestionProgress,
  WorkSuggestionDecision,
  WorkSuggestionError,
} from "@recount/app-ui/host";
import { TimeRange, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

import { defineIpcContract } from "./define-ipc-contract.ts";
import type { ChannelsOf } from "./define-ipc-contract.ts";

export const desktopIpc = {
  recordedActivity: {
    getSummary: defineIpcContract("recorded-activity/get-summary", {
      payload: Schema.Struct({ range: TimeRange }),
      success: RecordedActivitySummary,
      error: Schema.Never,
    }),
    getCaptureStatus: defineIpcContract(
      "recorded-activity/get-capture-status",
      {
        payload: Schema.Void,
        success: RecordedActivityStatus,
        error: Schema.Never,
      }
    ),
    retryCapture: defineIpcContract("recorded-activity/retry-capture", {
      payload: Schema.Void,
      success: RecordedActivityStatus,
      error: Schema.Never,
    }),
    setCaptureEnabled: defineIpcContract(
      "recorded-activity/set-capture-enabled",
      {
        payload: Schema.Struct({ enabled: Schema.Boolean }),
        success: RecordedActivityStatus,
        error: Schema.Never,
      }
    ),
  },
  workSuggestions: {
    generate: defineIpcContract("work-suggestions/generate", {
      payload: WorkSuggestionRequest,
      success: WorkSuggestionDay,
      error: WorkSuggestionError,
    }),
    getProgress: defineIpcContract("work-suggestions/get-progress", {
      payload: Schema.Struct({ runId: Schema.String }),
      success: WorkSuggestionProgress,
      error: WorkSuggestionError,
    }),
    cancel: defineIpcContract("work-suggestions/cancel", {
      payload: Schema.Struct({ runId: Schema.String }),
      success: Schema.Void,
      error: Schema.Never,
    }),
    getDay: defineIpcContract("work-suggestions/get-day", {
      payload: WorkSuggestionDayRange,
      success: WorkSuggestionDay,
      error: Schema.Never,
    }),
    recordDecision: defineIpcContract("work-suggestions/record-decision", {
      payload: Schema.Struct({
        dayRange: WorkSuggestionDayRange,
        decision: WorkSuggestionDecision,
      }),
      success: WorkSuggestionDay,
      error: Schema.Never,
    }),
  },
  dailyReview: {
    getSettings: defineIpcContract("daily-review/get-settings", {
      payload: Schema.Void,
      success: DailyReviewSettings,
      error: Schema.Never,
    }),
    setSettings: defineIpcContract("daily-review/set-settings", {
      payload: DailyReviewSettings,
      success: Schema.Void,
      error: Schema.Never,
    }),
    setActiveWorkspace: defineIpcContract("daily-review/set-active-workspace", {
      payload: ActiveWorkspace,
      success: Schema.Void,
      error: Schema.Never,
    }),
    takeRequestedReviewDay: defineIpcContract(
      "daily-review/take-requested-review-day",
      {
        payload: Schema.Void,
        success: Schema.NullOr(WorkSuggestionDayRange),
        error: Schema.Never,
      }
    ),
  },
  agentActivity: {
    getSettings: defineIpcContract("agent-activity/get-settings", {
      payload: Schema.Void,
      success: AgentActivitySettings,
      error: Schema.Never,
    }),
    setSettings: defineIpcContract("agent-activity/set-settings", {
      payload: AgentActivitySettings,
      success: AgentActivitySettings,
      error: Schema.Never,
    }),
    listRepositories: defineIpcContract("agent-activity/list-repositories", {
      payload: Schema.Struct({ workspaceId: WorkspaceId }),
      success: AgentRepositoryList,
      error: Schema.Never,
    }),
    setRepositoryMapping: defineIpcContract(
      "agent-activity/set-repository-mapping",
      {
        payload: AgentRepoMappingUpdate,
        success: Schema.Void,
        error: Schema.Never,
      }
    ),
    getRangeSummary: defineIpcContract("agent-activity/get-range-summary", {
      payload: AgentActivityRangeRequest,
      success: AgentActivityRangeSummary,
      error: Schema.Never,
    }),
    recordConfirmedSpend: defineIpcContract(
      "agent-activity/record-confirmed-spend",
      {
        payload: AgentConfirmedSpendRecord,
        success: Schema.Void,
        error: Schema.Never,
      }
    ),
    releaseConfirmedSpend: defineIpcContract(
      "agent-activity/release-confirmed-spend",
      {
        payload: AgentReleaseSpendRecord,
        success: Schema.Void,
        error: Schema.Never,
      }
    ),
  },
};

/**
 * Signals from the main process to the renderer. They carry no payload. The renderer reads the
 * details through requests.
 */
export const desktopSignals = {
  agentActivityChanged: "agent-activity/changed",
  reviewDayRequested: "daily-review/review-day-requested",
  suggestionsChanged: "work-suggestions/changed",
} as const;

export type DesktopSignal =
  (typeof desktopSignals)[keyof typeof desktopSignals];

export type DesktopIpcChannel = ChannelsOf<typeof desktopIpc>;

export const desktopIpcChannels: ReadonlySet<string> = new Set(
  Object.values(desktopIpc).flatMap((capability) =>
    Object.values<{ readonly channel: string }>(capability).map(
      ({ channel }) => channel
    )
  )
);

/**
 * What the preload exposes. It forwards JSON on the contract channels and never encodes or decodes:
 * the contract does that on each side of the wire.
 */
export interface DesktopBridge {
  readonly invoke: (
    channel: DesktopIpcChannel,
    ...args: ReadonlyArray<Schema.Json>
  ) => Promise<Schema.Json>;
  readonly signals: {
    readonly subscribe: (
      signal: DesktopSignal,
      listener: () => void
    ) => () => void;
  };
}
