import { Schema } from "effect";
import { contextBridge, ipcRenderer } from "electron";

import type { DesktopBridge } from "../ipc/contracts.ts";
import { desktopIpcChannels } from "../ipc/contracts.ts";

const bridge: DesktopBridge = {
  invoke: async (channel, ...args) => {
    // The renderer is typed, but the bridge is a security boundary, so it checks at run time too.
    if (!desktopIpcChannels.has(channel)) {
      throw new Error(`Unknown desktop channel: ${channel}`);
    }

    const result: unknown = await ipcRenderer.invoke(channel, ...args);

    return Schema.decodeUnknownSync(Schema.Json)(result);
  },
  signals: {
    subscribe: (signal, listener) => {
      // Drop the event. Renderers get the signal, never Electron objects.
      const handler = () => {
        listener();
      };

      ipcRenderer.on(signal, handler);

      return () => {
        ipcRenderer.removeListener(signal, handler);
      };
    },
  },
};

contextBridge.exposeInMainWorld("recount", bridge);
