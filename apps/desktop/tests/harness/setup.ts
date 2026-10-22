import { afterEach } from "vite-plus/test";

import { fakeElectron } from "./electron.ts";

afterEach(() => {
  fakeElectron.reset();
});
