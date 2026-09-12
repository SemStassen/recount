import { Layer } from "effect";

import { DesktopIpc } from "./ipc.ts";
import { MainWindow } from "./main-window.ts";
import { trackerDataDirectory } from "./tracker/paths.ts";
import { TrackerConnection } from "./tracker/transport.ts";

export const DesktopLayer = DesktopIpc.layer.pipe(
  Layer.provideMerge(
    Layer.merge(
      MainWindow.layer,
      TrackerConnection.layer(trackerDataDirectory())
    )
  )
);
