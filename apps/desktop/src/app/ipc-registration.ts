import type { Schema } from "effect";

import type { RequestResponseChannels } from "./ipc-contract.ts";

interface InvokeEvent {
  readonly sender: {
    readonly id: number;
  };
}

/** Electron registration with only the event fields desktop handlers consume. */
export interface IpcRegistration {
  readonly handle: (
    channel: keyof RequestResponseChannels,
    listener: (
      event: InvokeEvent,
      ...args: ReadonlyArray<Schema.Json | undefined>
    ) => Promise<Schema.Json>
  ) => void;
  readonly removeHandler: (channel: keyof RequestResponseChannels) => void;
}
