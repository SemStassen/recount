import type {
  RecordedActivitySummaryQuery,
  RecordedActivity,
} from "@recount/app-ui/host";
import { DateTime } from "effect";

import { desktopIpc } from "../ipc/contracts.ts";
import { invokeBridge } from "./invoke-bridge.ts";

/** Adapts the preload bridge to the shared capability contract. */
export const desktopRecordedActivity = {
  getRecordedActivitySummary: (query: RecordedActivitySummaryQuery) =>
    invokeBridge(
      async ({ recordedActivity }) =>
        await recordedActivity.getRecordedActivitySummary({
          query: {
            start: DateTime.formatIso(query.start),
            end: DateTime.formatIso(query.end),
          },
        }),
      desktopIpc.recordedActivity.getRecordedActivitySummary
    ),
  getCaptureStatus: invokeBridge(
    async ({ recordedActivity }) => await recordedActivity.getCaptureStatus(),
    desktopIpc.recordedActivity.getCaptureStatus
  ),
  retryCapture: invokeBridge(
    async ({ recordedActivity }) => await recordedActivity.retryCapture(),
    desktopIpc.recordedActivity.retryCapture
  ),
  setCaptureEnabled: (enabled) =>
    invokeBridge(
      async ({ recordedActivity }) =>
        await recordedActivity.setCaptureEnabled({ enabled }),
      desktopIpc.recordedActivity.setCaptureEnabled
    ),
} satisfies RecordedActivity;
