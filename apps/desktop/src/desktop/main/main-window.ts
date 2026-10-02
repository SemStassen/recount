import { Config, Context, Effect, Layer, Path, Semaphore } from "effect";
import type { UnknownError } from "effect/Cause";
import { app, BrowserWindow, shell } from "electron";

import { safeExternalUrl } from "./window-security.ts";

const openExternal = (url: string) =>
  Effect.tryPromise(async () => {
    await shell.openExternal(url);
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] failed to open external URL.", cause)
    )
  );

interface MainWindowShape {
  readonly openOrFocus: Effect.Effect<void, UnknownError>;
  readonly isTrustedSender: (id: number) => boolean;
}

/** Owns the native window, navigation policy, and window-scoped state. */
export class MainWindow extends Context.Service<MainWindow, MainWindowShape>()(
  "@recount/desktop/MainWindow"
) {
  static readonly layer = Layer.effect(
    MainWindow,
    Effect.gen(function* () {
      const path = yield* Path.Path;

      const developmentUrl = yield* app.isPackaged
        ? Effect.succeed(null)
        : Config.string("VITE_DEV_SERVER_URL").pipe(Config.withDefault(null));

      const devServer = URL.parse(developmentUrl ?? "");

      const developmentOrigin =
        devServer?.protocol === "http:" || devServer?.protocol === "https:"
          ? devServer.origin
          : undefined;

      const scope = yield* Effect.scope;
      const windowLock = yield* Semaphore.make(1);

      const launchExternal = (target: string) => {
        const url = safeExternalUrl(target);

        if (url !== undefined) {
          Effect.runFork(openExternal(url).pipe(Effect.forkIn(scope)));
        }
      };

      let mainWindow: BrowserWindow | undefined;

      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          if (mainWindow !== undefined && !mainWindow.isDestroyed()) {
            mainWindow.destroy();
          }
        })
      );

      return {
        openOrFocus: windowLock.withPermit(
          Effect.gen(function* () {
            if (mainWindow !== undefined && !mainWindow.isDestroyed()) {
              if (mainWindow.isMinimized()) {
                mainWindow.restore();
              }

              mainWindow.show();
              mainWindow.focus();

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

            const { webContents } = window;

            webContents.session.setPermissionRequestHandler(
              (_contents, _permission, callback) => {
                callback(false);
              }
            );
            webContents.session.setPermissionCheckHandler(() => false);

            webContents.setWindowOpenHandler(({ url }) => {
              launchExternal(url);

              return { action: "deny" };
            });

            webContents.on("will-navigate", (event, url) => {
              // Keep Vite reloads inside the desktop window.
              if (
                developmentOrigin !== undefined &&
                URL.parse(url)?.origin === developmentOrigin
              ) {
                return;
              }

              event.preventDefault();
              launchExternal(url);
            });

            yield* Effect.tryPromise(async () => {
              // Vite supplies a dev-server URL for live reload; built apps load the bundled HTML.
              if (developmentUrl !== null && developmentUrl !== "") {
                await window.loadURL(developmentUrl);

                return;
              }

              await window.loadFile(
                path.join(import.meta.dirname, "../renderer/index.html")
              );
            }).pipe(
              Effect.onError(() =>
                Effect.sync(() => {
                  if (!window.isDestroyed()) {
                    window.destroy();
                  }
                })
              )
            );
          })
        ),
        isTrustedSender: (id: number) =>
          mainWindow !== undefined &&
          !mainWindow.isDestroyed() &&
          mainWindow.webContents.id === id,
      };
    })
  );
}
