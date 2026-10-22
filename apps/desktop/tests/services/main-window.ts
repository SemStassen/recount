import type { Context } from "effect";
import { Effect, Layer } from "effect";

import { MainWindow } from "../../src/main/main-window.ts";

export const mainWindowStubLayer = (
  overrides: Partial<Context.Service.Shape<typeof MainWindow>> = {}
) =>
  Layer.succeed(
    MainWindow,
    MainWindow.of({
      openOrFocus: Effect.die(new Error("Unexpected MainWindow.openOrFocus")),
      close: Effect.die(new Error("Unexpected MainWindow.close")),
      isTrustedSender: () => false,
      withRenderer: (operation) => operation,
      ...overrides,
    })
  );
