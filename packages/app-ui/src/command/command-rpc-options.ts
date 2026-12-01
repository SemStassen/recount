import type { Headers } from "effect/http";

export interface CommandRpcOptions {
  readonly headers: Headers.Input;
}
