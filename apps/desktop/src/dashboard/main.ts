import { Effect } from "effect";
import { app } from "electron";

import { application } from "./application.ts";
import { DesktopLayer } from "./composition.ts";

Effect.runFork(
  application.pipe(
    Effect.scoped,
    Effect.provide(DesktopLayer),
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] application failed.", cause)
    ),
    Effect.ensuring(
      Effect.sync(() => {
        app.exit();
      })
    )
  )
);
