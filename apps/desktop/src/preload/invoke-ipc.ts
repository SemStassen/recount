import { Schema } from "effect";
import { ipcRenderer } from "electron";

import type { DesktopIpcOperation } from "../ipc/contracts.ts";
import type { Invoke } from "../ipc/define-ipc-contract.ts";

/** Checks transport replies as JSON; operation codecs validate their contents. */
export const invokeIpc = async <Operation extends DesktopIpcOperation>(
  operation: Operation,
  // Infer from the operation alone; arguments must not widen its payload type.
  ...args: Parameters<Invoke<NoInfer<Operation>>>
): Promise<Schema.Json> => {
  const result: unknown = await ipcRenderer.invoke(operation.channel, ...args);

  return Schema.decodeUnknownSync(Schema.Json)(result);
};
