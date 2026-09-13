import { assert, describe, it } from "@effect/vitest";

import { safeExternalUrl } from "./window-security.ts";

describe(safeExternalUrl, () => {
  it("allows normalized web and mail URLs to open externally", () => {
    assert.strictEqual(
      safeExternalUrl("https://example.com/docs?from=desktop"),
      "https://example.com/docs?from=desktop"
    );
    assert.strictEqual(
      safeExternalUrl("mailto:hello@example.com"),
      "mailto:hello@example.com"
    );
  });

  it("rejects local, executable, and malformed URLs", () => {
    assert.strictEqual(safeExternalUrl("file:///bin/sh"), undefined);
    assert.strictEqual(safeExternalUrl("shell:open"), undefined);
    assert.strictEqual(safeExternalUrl("not a URL"), undefined);
  });
});
