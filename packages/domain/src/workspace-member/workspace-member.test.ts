import { describe, expect, it } from "@effect/vitest";
import { generateUuid, UserId, WorkspaceMemberId } from "@recount/kernel";
import { Option } from "effect";

import {
  ActiveWorkspaceMember,
  claimWorkspaceMember,
  findWorkspaceMemberForEmail,
  InactiveWorkspaceMember,
  WorkspaceMemberUsername,
} from "./workspace-member.ts";

const activeWorkspaceMember = ActiveWorkspaceMember.make({
  avatarFileId: null,
  status: "active",
  id: WorkspaceMemberId.make(generateUuid()),
  username: WorkspaceMemberUsername.make("Active Person"),
  userId: UserId.make(generateUuid()),
  role: "member",
});

const inactiveWorkspaceMember = InactiveWorkspaceMember.make({
  avatarFileId: null,
  status: "inactive",
  id: WorkspaceMemberId.make(generateUuid()),
  username: WorkspaceMemberUsername.make("Inactive Person"),
});

describe(findWorkspaceMemberForEmail, () => {
  it("prefers an Active Workspace Member over an Inactive one", () => {
    expect(
      findWorkspaceMemberForEmail([
        inactiveWorkspaceMember,
        activeWorkspaceMember,
      ])
    ).toStrictEqual(Option.some(activeWorkspaceMember));
  });

  it("falls back to an Inactive Workspace Member", () => {
    expect(
      findWorkspaceMemberForEmail([inactiveWorkspaceMember])
    ).toStrictEqual(Option.some(inactiveWorkspaceMember));
  });

  it("finds nothing when no Member matches", () => {
    expect(findWorkspaceMemberForEmail([])).toStrictEqual(Option.none());
  });
});

describe(claimWorkspaceMember, () => {
  const suspendedWorkspaceMember = InactiveWorkspaceMember.make({
    ...activeWorkspaceMember,
    status: "inactive",
    role: null,
  });

  it("lets any User claim an Inactive Workspace Member that has no User", () => {
    const userId = UserId.make(generateUuid());

    expect(
      claimWorkspaceMember(inactiveWorkspaceMember, userId, "admin")
    ).toStrictEqual(
      Option.some(
        ActiveWorkspaceMember.make({
          ...inactiveWorkspaceMember,
          status: "active",
          userId,
          role: "admin",
        })
      )
    );
  });

  it("lets only its own User claim a suspended Workspace Member", () => {
    expect(
      Option.isSome(
        claimWorkspaceMember(
          suspendedWorkspaceMember,
          activeWorkspaceMember.userId,
          "member"
        )
      )
    ).toBe(true);
    expect(
      claimWorkspaceMember(
        suspendedWorkspaceMember,
        UserId.make(generateUuid()),
        "member"
      )
    ).toStrictEqual(Option.none());
  });

  it("never claims an Active Workspace Member", () => {
    expect(
      claimWorkspaceMember(
        activeWorkspaceMember,
        activeWorkspaceMember.userId,
        "member"
      )
    ).toStrictEqual(Option.none());
  });
});
