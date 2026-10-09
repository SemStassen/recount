import { describe, expect, it } from "@effect/vitest";

import { safeExternalUrl } from "./window-security.ts";

describe(safeExternalUrl, () => {
  it("allows normalized web and mail URLs to open externally", () => {
    expect(safeExternalUrl("https://example.com/docs?from=desktop")).toBe(
      "https://example.com/docs?from=desktop"
    );
    expect(safeExternalUrl("mailto:hello@example.com")).toBe(
      "mailto:hello@example.com"
    );
  });

  it("rejects local, executable, and malformed URLs", () => {
    expect(safeExternalUrl("file:///bin/sh")).toBeUndefined();
    expect(safeExternalUrl("shell:open")).toBeUndefined();
    expect(safeExternalUrl("not a URL")).toBeUndefined();
  });
});
