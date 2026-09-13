import { NodeServices } from "@effect/platform-node";
import { trackerDataDirectory } from "@recount/desktop-tracker/paths";
import { TrackerConnection } from "@recount/desktop-tracker/transport";
import { Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { DesktopIpc } from "./ipc.ts";
import { MainWindow } from "./main-window.ts";

const desktopCapabilities = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    return Layer.merge(
      MainWindow.layer,
      TrackerConnection.layer(trackerDataDirectory(path))
    );
  })
).pipe(Layer.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer)));

export const DesktopLayer = DesktopIpc.layer.pipe(
  Layer.provideMerge(desktopCapabilities)
);
