import type { Context } from "effect";
import { Effect, Layer } from "effect";

import { MainWindow } from "../../src/application/main/main-window.ts";

export const mainWindowTestLayer = (
  overrides: Partial<Context.Service.Shape<typeof MainWindow>> = {}
) =>
  Layer.succeed(
    MainWindow,
    MainWindow.of({
      openOrFocus: Effect.die("Unexpected MainWindow.openOrFocus"),
      isTrustedSender: () => false,
      ...overrides,
    })
  );
