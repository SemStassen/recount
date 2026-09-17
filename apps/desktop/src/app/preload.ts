import { contextBridge } from "electron";

import type { DesktopPreloadApi } from "./ipc-contract.ts";
import { invoke } from "./ipc-renderer.ts";

const bridge: DesktopPreloadApi = {
  screenObservation: {
    getActivitySummary: async (query) =>
      await invoke("screenObservation:getActivitySummary", query ?? {}),
    getStatus: async () => await invoke("screenObservation:getStatus"),
    retryCapture: async () => await invoke("screenObservation:retryCapture"),
    setCapturePreference: async (preference) =>
      await invoke("screenObservation:setCapturePreference", preference),
    syncSession: async (authorization) =>
      await invoke("screenObservation:syncSession", authorization),
  },
};

contextBridge.exposeInMainWorld("recount", bridge);
