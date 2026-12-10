import { Effect } from "effect";
import type { Schema } from "effect";

import { desktopIpc } from "../ipc/contracts.ts";
import { AgentActivityService } from "./agent-activity/agent-activity-service.ts";
import { DailyReviewStore } from "./daily-review/daily-review-store.ts";
import { Recorder } from "./recorder/recorder.ts";
import { WorkSuggestionHost } from "./work-suggestions/work-suggestion-host.ts";

export interface DesktopIpcHandler {
  readonly lifetime: "document" | "process";
  readonly handle: (
    ...args: ReadonlyArray<Schema.Json | undefined>
  ) => Effect.Effect<Schema.Json, unknown>;
}

const { recordedActivity, workSuggestions, dailyReview, agentActivity } =
  desktopIpc;

export const recordedActivityIpcHandlers = Effect.gen(function* () {
  const recorder = yield* Recorder;

  return {
    [recordedActivity.getSummary.channel]: {
      lifetime: "document",
      handle: recordedActivity.getSummary.handle(({ range }) =>
        recorder.getRecordedActivitySummary(range)
      ),
    },
    [recordedActivity.getCaptureStatus.channel]: {
      lifetime: "document",
      handle: recordedActivity.getCaptureStatus.handle(
        () => recorder.getCaptureStatus
      ),
    },
    // Accepted capture mutations outlive the requesting document.
    [recordedActivity.retryCapture.channel]: {
      lifetime: "process",
      handle: recordedActivity.retryCapture.handle(() => recorder.retryCapture),
    },
    [recordedActivity.setCaptureEnabled.channel]: {
      lifetime: "process",
      handle: recordedActivity.setCaptureEnabled.handle(({ enabled }) =>
        recorder.setCaptureEnabled(enabled)
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});

export const workSuggestionsIpcHandlers = Effect.gen(function* () {
  const workSuggestionHost = yield* WorkSuggestionHost;

  return {
    [workSuggestions.generate.channel]: {
      lifetime: "document",
      handle: workSuggestions.generate.handle((request) =>
        workSuggestionHost.generate(request)
      ),
    },
    [workSuggestions.getProgress.channel]: {
      lifetime: "document",
      handle: workSuggestions.getProgress.handle(({ runId }) =>
        workSuggestionHost.getProgress(runId)
      ),
    },
    [workSuggestions.cancel.channel]: {
      lifetime: "document",
      handle: workSuggestions.cancel.handle(({ runId }) =>
        workSuggestionHost.cancel(runId)
      ),
    },
    [workSuggestions.getDay.channel]: {
      lifetime: "document",
      handle: workSuggestions.getDay.handle((dayRange) =>
        workSuggestionHost.getDay(dayRange)
      ),
    },
    // The interface acted on this decision, so the host must store it, also if the window closes.
    [workSuggestions.recordDecision.channel]: {
      lifetime: "process",
      handle: workSuggestions.recordDecision.handle(({ dayRange, decision }) =>
        workSuggestionHost.recordDecision(dayRange, decision)
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});

export const dailyReviewIpcHandlers = Effect.gen(function* () {
  const dailyReviewStore = yield* DailyReviewStore;

  return {
    [dailyReview.getSettings.channel]: {
      lifetime: "document",
      handle: dailyReview.getSettings.handle(
        () => dailyReviewStore.getSettings
      ),
    },
    [dailyReview.setSettings.channel]: {
      lifetime: "process",
      handle: dailyReview.setSettings.handle((settings) =>
        dailyReviewStore.setSettings(settings)
      ),
    },
    [dailyReview.setActiveWorkspace.channel]: {
      lifetime: "process",
      handle: dailyReview.setActiveWorkspace.handle((activeWorkspace) =>
        dailyReviewStore.setActiveWorkspace(activeWorkspace)
      ),
    },
    [dailyReview.takeRequestedReviewDay.channel]: {
      lifetime: "document",
      handle: dailyReview.takeRequestedReviewDay.handle(
        () => dailyReviewStore.takeRequestedReviewDay
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});

export const agentActivityIpcHandlers = Effect.gen(function* () {
  const agentActivityService = yield* AgentActivityService;

  return {
    [agentActivity.getSettings.channel]: {
      lifetime: "document",
      handle: agentActivity.getSettings.handle(
        () => agentActivityService.getSettings
      ),
    },
    [agentActivity.setSettings.channel]: {
      lifetime: "process",
      handle: agentActivity.setSettings.handle((settings) =>
        agentActivityService.setSettings(settings)
      ),
    },
    [agentActivity.listRepositories.channel]: {
      lifetime: "document",
      handle: agentActivity.listRepositories.handle(({ workspaceId }) =>
        agentActivityService.listRepositories(workspaceId)
      ),
    },
    [agentActivity.setRepositoryMapping.channel]: {
      lifetime: "process",
      handle: agentActivity.setRepositoryMapping.handle((update) =>
        agentActivityService.setRepositoryMapping(update)
      ),
    },
    [agentActivity.getRangeSummary.channel]: {
      lifetime: "document",
      handle: agentActivity.getRangeSummary.handle((request) =>
        agentActivityService.getRangeSummary(request)
      ),
    },
    [agentActivity.recordConfirmedSpend.channel]: {
      lifetime: "process",
      handle: agentActivity.recordConfirmedSpend.handle((record) =>
        agentActivityService.recordConfirmedSpend(record)
      ),
    },
    [agentActivity.releaseConfirmedSpend.channel]: {
      lifetime: "process",
      handle: agentActivity.releaseConfirmedSpend.handle((record) =>
        agentActivityService.releaseConfirmedSpend(record)
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});
