import { describe, expect, it } from "@effect/vitest";
import { generateUuid, UserId, WorkspaceMemberId } from "@recount/kernel";
import { Option } from "effect";

import {
  ActiveWorkspaceMember,
  findWorkspaceMemberForEmail,
  InactiveWorkspaceMember,
  WorkspaceMemberUsername,
} from "./workspace-member.ts";

const activeWorkspaceMember = ActiveWorkspaceMember.make({
  status: "active",
  id: WorkspaceMemberId.make(generateUuid()),
  username: WorkspaceMemberUsername.make("Active Person"),
  userId: UserId.make(generateUuid()),
  role: "member",
});

const inactiveWorkspaceMember = InactiveWorkspaceMember.make({
  status: "inactive",
  id: WorkspaceMemberId.make(generateUuid()),
  username: WorkspaceMemberUsername.make("Imported Person"),
});

describe(findWorkspaceMemberForEmail, () => {
  it("prefers an Active Member over an Inactive one", () => {
    expect(
      findWorkspaceMemberForEmail([
        inactiveWorkspaceMember,
        activeWorkspaceMember,
      ])
    ).toStrictEqual(Option.some(activeWorkspaceMember));
  });

  it("falls back to an Inactive Member", () => {
    expect(
      findWorkspaceMemberForEmail([inactiveWorkspaceMember])
    ).toStrictEqual(Option.some(inactiveWorkspaceMember));
  });

  it("finds nothing when no Member matches", () => {
    expect(findWorkspaceMemberForEmail([])).toStrictEqual(Option.none());
  });
});
