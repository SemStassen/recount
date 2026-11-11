import { describe, expect, it } from "@effect/vitest";
import { generateUuid, UserId, WorkspaceMemberId } from "@recount/kernel";
import { Option } from "effect";

import {
  ActiveWorkspaceMember,
  findWorkspaceMemberForEmail,
  ImportedWorkspaceMember,
  WorkspaceMemberUsername,
} from "./workspace-member.ts";

const activeWorkspaceMember = ActiveWorkspaceMember.make({
  status: "active",
  id: WorkspaceMemberId.make(generateUuid()),
  username: WorkspaceMemberUsername.make("Active Person"),
  userId: UserId.make(generateUuid()),
  role: "member",
});

const importedWorkspaceMember = ImportedWorkspaceMember.make({
  status: "imported",
  id: WorkspaceMemberId.make(generateUuid()),
  username: WorkspaceMemberUsername.make("Imported Person"),
});

describe(findWorkspaceMemberForEmail, () => {
  it("prefers an Active Member over an Imported one", () => {
    expect(
      findWorkspaceMemberForEmail([
        importedWorkspaceMember,
        activeWorkspaceMember,
      ])
    ).toStrictEqual(Option.some(activeWorkspaceMember));
  });

  it("falls back to an Imported Member", () => {
    expect(
      findWorkspaceMemberForEmail([importedWorkspaceMember])
    ).toStrictEqual(Option.some(importedWorkspaceMember));
  });

  it("finds nothing when no Member matches", () => {
    expect(findWorkspaceMemberForEmail([])).toStrictEqual(Option.none());
  });
});
