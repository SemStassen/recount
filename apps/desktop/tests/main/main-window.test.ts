import * as NodePath from "@effect/platform-node/NodePath";
import { assert, describe, expect, it } from "@effect/vitest";
import { ConfigProvider, Context, Effect, Layer } from "effect";

import { bundledRendererOrigin } from "../../src/main/bundled-renderer-requests.ts";
import { MainWindow } from "../../src/main/main-window.ts";
import { fakeElectron } from "../harness/electron.ts";

const developmentUrl = "http://localhost:3001/";

const openDashboard = Effect.gen(function* () {
  const context = yield* Layer.build(
    MainWindow.layer.pipe(
      Layer.provide(NodePath.layer),
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({ VITE_DEV_SERVER_URL: developmentUrl })
        )
      )
    )
  );

  yield* Context.get(context, MainWindow).openOrFocus;
  const dashboard = fakeElectron.window;
  assert.ok(dashboard);

  return dashboard;
});

describe("dashboard window", () => {
  it.effect(
    "navigation never leaves the app origin and only web links open in the browser",
    () =>
      Effect.gen(function* () {
        const { webContents } = yield* openDashboard;

        expect(
          webContents.navigate(`${developmentUrl}workspace/settings`)
        ).toBe(true);
        expect(webContents.navigate("https://example.com/docs")).toBe(false);
        expect(webContents.navigate("http://localhost:3002/")).toBe(false);
        expect(webContents.navigate("file:///bin/sh")).toBe(false);
        expect(webContents.openWindow("https://example.com/new")).toStrictEqual(
          {
            action: "deny",
          }
        );

        yield* fakeElectron.waitFor(
          () => fakeElectron.state.openedExternally.length === 3
        );
        expect(fakeElectron.state.openedExternally).toStrictEqual([
          "https://example.com/docs",
          "http://localhost:3002/",
          "https://example.com/new",
        ]);
      })
  );

  it.effect("a packaged app ignores a configured dev server", () =>
    Effect.gen(function* () {
      fakeElectron.state.isPackaged = true;
      const dashboard = yield* openDashboard;

      expect(dashboard.url).toBe(bundledRendererOrigin);
      expect(dashboard.webContents.navigate(developmentUrl)).toBe(false);
    })
  );
});
