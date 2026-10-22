import type { ApplicationBridge } from "../ipc/application-bridge.ts";

declare global {
  interface Window {
    readonly recount?: ApplicationBridge;
  }
}
