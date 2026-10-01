import { Schema } from "effect";
import { ipcRenderer } from "electron";

import type { IpcInvokeChannels } from "../bridge/desktop-bridge.ts";

/** Checks transport replies as JSON; operation codecs validate their contents. */
export const invokeIpc = async <Channel extends keyof IpcInvokeChannels>(
  channel: Channel,
  ...args: Parameters<IpcInvokeChannels[Channel]>
): Promise<Schema.Json> =>
  Schema.decodeUnknownSync(Schema.Json)(
    await ipcRenderer.invoke(channel, ...args)
  );
