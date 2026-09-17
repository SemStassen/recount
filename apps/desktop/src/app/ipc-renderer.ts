import { Schema } from "effect";
import { ipcRenderer } from "electron";

import type { RequestResponseChannels } from "./ipc-contract.ts";

/** Checks transport replies as JSON; operation codecs validate their contents. */
export const invoke = async <Channel extends keyof RequestResponseChannels>(
  channel: Channel,
  ...args: Parameters<RequestResponseChannels[Channel]>
): Promise<Schema.Json> =>
  Schema.decodeUnknownSync(Schema.Json)(
    await ipcRenderer.invoke(channel, ...args)
  );
