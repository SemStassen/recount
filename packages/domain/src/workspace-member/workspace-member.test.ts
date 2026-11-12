import { describe, expect, it } from "@effect/vitest";
import { generateUuid, UserId, WorkspaceMemberId } from "@recount/kernel";
import { Option } from "effect";

import {
  ActiveWorkspaceMember,
  canClaimWorkspaceMember,
  deactivateWorkspaceMember,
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

describe(canClaimWorkspaceMember, () => {
  const removedWorkspaceMember = deactivateWorkspaceMember(
    activeWorkspaceMember
  );

  it("lets any User claim an Inactive Member that has no User", () => {
    expect(
      canClaimWorkspaceMember(
        inactiveWorkspaceMember,
        UserId.make(generateUuid())
      )
    ).toBe(true);
  });

  it("lets only its own User claim a removed Member", () => {
    expect(
      canClaimWorkspaceMember(
        removedWorkspaceMember,
        activeWorkspaceMember.userId
      )
    ).toBe(true);
    expect(
      canClaimWorkspaceMember(
        removedWorkspaceMember,
        UserId.make(generateUuid())
      )
    ).toBe(false);
  });

  it("never claims an Active Member", () => {
    expect(
      canClaimWorkspaceMember(
        activeWorkspaceMember,
        activeWorkspaceMember.userId
      )
    ).toBe(false);
  });
});
