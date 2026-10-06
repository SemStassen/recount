import { Schema } from "effect";
import { ipcRenderer } from "electron";

import type { ApplicationIpcOperation } from "../bridge/application-bridge.ts";
import type { Invoke } from "../bridge/ipc-contract.ts";

/** Checks transport replies as JSON; operation codecs validate their contents. */
export const invokeIpc = async <Operation extends ApplicationIpcOperation>(
  operation: Operation,
  // Infer from the operation alone; arguments must not widen its payload type.
  ...args: Parameters<Invoke<NoInfer<Operation>>>
): Promise<Schema.Json> =>
  Schema.decodeUnknownSync(Schema.Json)(
    await ipcRenderer.invoke(operation.channel, ...args)
  );
