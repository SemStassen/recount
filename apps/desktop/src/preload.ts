import { contextBridge, ipcRenderer } from "electron";

import { desktopIpc } from "./ipc-contract.ts";
import type { DesktopPreloadApi } from "./ipc-contract.ts";

// Replies are unknown across IPC; the renderer adapter validates the contract.
const bridge: DesktopPreloadApi = {
  screenObservation: {
    getActivitySummary: async (query): Promise<unknown> =>
      await ipcRenderer.invoke(
        desktopIpc.screenObservation.getActivitySummary,
        query ?? {}
      ),
    getStatus: async (): Promise<unknown> =>
      await ipcRenderer.invoke(desktopIpc.screenObservation.getStatus),
    retryCollector: async (): Promise<unknown> =>
      await ipcRenderer.invoke(desktopIpc.screenObservation.retryCollector),
    setCapturePreference: async (preference): Promise<unknown> =>
      await ipcRenderer.invoke(
        desktopIpc.screenObservation.setCapturePreference,
        preference
      ),
    updateAuthorization: async (authorization): Promise<unknown> =>
      await ipcRenderer.invoke(
        desktopIpc.screenObservation.updateAuthorization,
        authorization
      ),
  },
};

contextBridge.exposeInMainWorld("recount", bridge);
