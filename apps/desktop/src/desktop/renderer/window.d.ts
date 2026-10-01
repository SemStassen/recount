import type { DesktopBridge } from "../bridge/desktop-bridge.ts";

declare global {
  interface Window {
    readonly recount?: DesktopBridge;
  }
}
