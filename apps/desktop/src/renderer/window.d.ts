import type { ApplicationBridge } from "../bridge/application-bridge.ts";

declare global {
  interface Window {
    readonly recount?: ApplicationBridge;
  }
}
