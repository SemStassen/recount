import type { RecordedActivity } from "@recount/app-ui/host";

import { desktopIpc } from "../ipc/contracts.ts";
import { invokeBridge } from "./invoke-bridge.ts";

const { recordedActivity } = desktopIpc;

export const desktopRecordedActivity = {
  getRecordedActivitySummary: (range) =>
    invokeBridge(recordedActivity.getRecordedActivitySummary, { range }),
  getCaptureStatus: invokeBridge(recordedActivity.getCaptureStatus),
  retryCapture: invokeBridge(recordedActivity.retryCapture),
  setCaptureEnabled: (enabled) =>
    invokeBridge(recordedActivity.setCaptureEnabled, { enabled }),
} satisfies RecordedActivity;
