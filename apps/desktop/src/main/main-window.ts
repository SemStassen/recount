import { HttpUrlFromString } from "@recount/kernel";
import type { Cause } from "effect";
import {
  Config,
  Context,
  Effect,
  FiberSet,
  Layer,
  Path,
  Semaphore,
  Scope,
} from "effect";
import { app, BrowserWindow, nativeImage, shell } from "electron";

import type { DesktopSignal } from "../ipc/contracts.ts";
import appIconDataUrl from "./app-icon.png?inline";
import { bundledRendererOrigin } from "./bundled-renderer-requests.ts";
import { mountBundledRenderer } from "./bundled-renderer.ts";
import { isOpenedAtLogin } from "./login-item.ts";
import { acquireRendererRequestOwner } from "./renderer-request-owner.ts";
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
  readonly openOrFocus: Effect.Effect<void, Cause.UnknownError>;
  readonly close: Effect.Effect<void>;
  readonly withRenderer: <A, E>(
    operation: Effect.Effect<A, E>
  ) => Effect.Effect<A, E>;
  readonly isTrustedSender: (id: number) => boolean;
  readonly signal: (channel: DesktopSignal) => void;
}

/** Owns the dashboard window, its Dock presence, navigation policy, and window-scoped state. */
export class MainWindow extends Context.Service<MainWindow, MainWindowShape>()(
  "@recount/desktop/MainWindow"
) {
  static readonly layer = Layer.effect(
    MainWindow,
    Effect.gen(function* () {
      const path = yield* Path.Path;

      const developmentUrl = yield* app.isPackaged
        ? Effect.succeed(null)
        : Config.schema(HttpUrlFromString, "VITE_DEV_SERVER_URL").pipe(
            Config.withDefault(null)
          );

      const developmentOrigin = developmentUrl?.origin;

      const run = yield* FiberSet.makeRuntime();
      const requests = yield* acquireRendererRequestOwner;
      const owner = yield* Effect.scope;
      const windowLock = yield* Semaphore.make(1);

      const launchExternal = (target: string) => {
        const url = safeExternalUrl(target);

        if (url !== undefined) {
          run(openExternal(url));
        }
      };

      let mainWindow: BrowserWindow | undefined;
      let hasMountedRenderer = false;

      // Development runs inside Electron.app, so the Dock would show its icon.
      if (!app.isPackaged) {
        app.dock?.setIcon(nativeImage.createFromDataURL(appIconDataUrl));
      }

      // The Dock icon shows only while the dashboard is open.
      if (isOpenedAtLogin()) {
        app.dock?.hide();
      }

      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          if (mainWindow !== undefined && !mainWindow.isDestroyed()) {
            mainWindow.destroy();
          }
        })
      );

      return MainWindow.of({
        withRenderer: requests.run,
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

            yield* Effect.tryPromise(async () => {
              await app.dock?.show();
            });

            if (app.isPackaged && !hasMountedRenderer) {
              yield* mountBundledRenderer.pipe(
                Effect.provideService(Scope.Scope, owner),
                Effect.provideService(Path.Path, path)
              );
              hasMountedRenderer = true;
            }

            const window = new BrowserWindow({
              width: 800,
              height: 600,
              // Shown once the page has painted, so the window never flashes an empty frame.
              show: false,
              webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                preload: path.join(import.meta.dirname, "preload.cjs"),
              },
            });

            mainWindow = window;

            window.once("ready-to-show", () => {
              window.show();
            });

            window.once("closed", () => {
              if (mainWindow === window) {
                mainWindow = undefined;
                // Capture continues from the menu bar while the dashboard is closed.
                app.dock?.hide();
              }
            });

            const { webContents } = window;
            requests.attach(webContents);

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
              const applicationOrigin = app.isPackaged
                ? bundledRendererOrigin
                : developmentOrigin;

              // Keep bundled routes and Vite reloads inside the dashboard window.
              if (
                applicationOrigin !== undefined &&
                URL.parse(url)?.origin === applicationOrigin
              ) {
                return;
              }

              event.preventDefault();
              launchExternal(url);
            });

            yield* Effect.tryPromise(async () => {
              // Vite supplies a dev-server URL for live reload; built apps load the bundled HTML.
              if (developmentUrl !== null) {
                await window.loadURL(developmentUrl.href);

                return;
              }

              if (app.isPackaged) {
                await window.loadURL(bundledRendererOrigin);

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
        close: Effect.sync(() => {
          mainWindow?.close();
        }),
        isTrustedSender: (id: number) =>
          mainWindow !== undefined &&
          !mainWindow.isDestroyed() &&
          mainWindow.webContents.id === id,
        signal: (channel) => {
          if (mainWindow !== undefined && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send(channel);
          }
        },
      });
    })
  );
}
