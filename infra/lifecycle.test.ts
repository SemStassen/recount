import { describe, expect, it } from "vite-plus/test";

import { canDeployPreview, shouldCleanPreview } from "./lifecycle.ts";
import type { PullRequestState } from "./lifecycle.ts";

const open: PullRequestState = {
  state: "open",
  head: {
    sha: "current",
    ref: "feature",
    repo: { full_name: "owner/recount" },
  },
};

describe("preview lifecycle guards", () => {
  it("deploys only the current open same-repository head", () => {
    expect(canDeployPreview(open, "owner/recount", "current", true)).toBe(true);
    expect(canDeployPreview(open, "owner/recount", "stale", true)).toBe(false);
    expect(canDeployPreview(open, "fork/recount", "current", true)).toBe(false);
    expect(canDeployPreview(open, "owner/recount", "current", false)).toBe(
      false
    );
    expect(
      canDeployPreview(
        { ...open, state: "closed" },
        "owner/recount",
        "current",
        true
      )
    ).toBe(false);
  });

  it("cleans closed, removed, or branchless PRs while preserving reopened ones", () => {
    expect(shouldCleanPreview({ ...open, state: "closed" }, true)).toBe(true);
    expect(shouldCleanPreview(undefined, false)).toBe(true);
    expect(shouldCleanPreview(open, false)).toBe(true);
    expect(shouldCleanPreview(open, true)).toBe(false);
  });
});
