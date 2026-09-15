import { Context, Effect, Layer, Path, Semaphore } from "effect";
import { BrowserWindow, shell } from "electron";

import { safeExternalUrl } from "./window-security.ts";

const openExternal = (url: string) =>
  Effect.tryPromise(async () => {
    await shell.openExternal(url);
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] failed to open external URL.", cause)
    )
  );

const configureNavigationSecurity = (
  window: BrowserWindow,
  launchExternal: (url: string) => void
): void => {
  /* oxlint-disable promise/prefer-await-to-callbacks -- Electron's permission API is callback-based. */
  window.webContents.session.setPermissionRequestHandler(
    (_webContents, _permission, callback) => {
      callback(false);
    }
  );
  /* oxlint-enable promise/prefer-await-to-callbacks */

  window.webContents.setWindowOpenHandler(({ url }) => {
    const externalUrl = safeExternalUrl(url);

    if (externalUrl !== undefined) {
      launchExternal(externalUrl);
    }

    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event, url) => {
    event.preventDefault();
    const externalUrl = safeExternalUrl(url);

    if (externalUrl !== undefined) {
      launchExternal(externalUrl);
    }
  });
};

const loadRenderer = (window: BrowserWindow, path: Path.Path) =>
  Effect.tryPromise(async () => {
    const developmentUrl = process.env.VITE_DEV_SERVER_URL;
    await (developmentUrl === undefined
      ? window.loadFile(path.join(import.meta.dirname, "../dist/index.html"))
      : window.loadURL(developmentUrl));
  });

const makeMainWindow = Effect.gen(function* () {
  const path = yield* Path.Path;
  const scope = yield* Effect.scope;
  const openings = yield* Semaphore.make(1);
  let mainWindow: BrowserWindow | undefined;

  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      if (mainWindow !== undefined && !mainWindow.isDestroyed()) {
        mainWindow.destroy();
      }
    })
  );

  const hasWindow = Effect.sync(
    () => mainWindow !== undefined && !mainWindow.isDestroyed()
  );

  const isTrustedSender = (id: number) =>
    Effect.sync(
      () =>
        mainWindow !== undefined &&
        !mainWindow.isDestroyed() &&
        mainWindow.webContents.id === id
    );

  const open = openings.withPermit(
    Effect.gen(function* () {
      if (mainWindow !== undefined && !mainWindow.isDestroyed()) {
        mainWindow.show();

        return;
      }

      const window = new BrowserWindow({
        width: 800,
        height: 600,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          preload: path.join(import.meta.dirname, "preload.mjs"),
        },
      });

      mainWindow = window;
      window.once("closed", () => {
        if (mainWindow === window) {
          mainWindow = undefined;
        }
      });

      configureNavigationSecurity(window, (url) => {
        Effect.runFork(openExternal(url).pipe(Effect.forkIn(scope)));
      });

      yield* loadRenderer(window, path).pipe(
        Effect.onError(() =>
          Effect.sync(() => {
            if (!window.isDestroyed()) {
              window.destroy();
            }
          })
        )
      );
    })
  );

  return { open, hasWindow, isTrustedSender };
});

/** Owns the native window, navigation policy, and window-scoped state. */
export class MainWindow extends Context.Service<
  MainWindow,
  Effect.Success<typeof makeMainWindow>
>()("@recount/desktop/MainWindow") {
  static readonly layer = Layer.effect(MainWindow, makeMainWindow);
}
