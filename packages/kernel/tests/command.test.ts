import { describe, expect, it } from "@effect/vitest";

import { mayRunCommand } from "../src/command.ts";
import { anyWorkspaceMember, workspaceMembersWith } from "../src/permission.ts";

describe(mayRunCommand, () => {
  it("lets every role run a Command open to any Workspace Member", () => {
    expect(mayRunCommand("member", { access: anyWorkspaceMember })).toBe(true);
  });

  it("refuses a role that lacks one of the Command's permissions", () => {
    const access = workspaceMembersWith("manageProjects", "manageBilling");

    expect(mayRunCommand("member", { access })).toBe(false);
    expect(mayRunCommand("owner", { access })).toBe(true);
  });
});
