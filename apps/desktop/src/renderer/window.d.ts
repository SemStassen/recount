import type { DesktopBridge } from "../ipc/contracts.ts";

declare global {
  interface Window {
    readonly recount?: DesktopBridge;
  }
}
