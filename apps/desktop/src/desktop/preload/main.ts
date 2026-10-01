import { contextBridge } from "electron";

import type { DesktopBridge } from "../bridge/desktop-bridge.ts";
import { screenObservationChannels } from "../bridge/screen-observation-ipc.ts";
import { invokeIpc } from "./invoke-ipc.ts";

const bridge: DesktopBridge = {
  screenObservation: {
    getActivitySummary: async (payload) =>
      await invokeIpc(screenObservationChannels.getActivitySummary, payload),
    getStatus: async () => await invokeIpc(screenObservationChannels.getStatus),
    retryCapture: async () =>
      await invokeIpc(screenObservationChannels.retryCapture),
    setCapturePreference: async (payload) =>
      await invokeIpc(screenObservationChannels.setCapturePreference, payload),
  },
};

contextBridge.exposeInMainWorld("recount", bridge);
