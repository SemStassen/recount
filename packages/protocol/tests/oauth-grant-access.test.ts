import { describe, expect, it } from "@effect/vitest";
import { SyncCommand } from "@recount/domain/command";
import { requiredOauthScope } from "@recount/kernel";
import { Option } from "effect";

import { AppRpcs } from "#rpc/index.ts";
import {
  oauthGrantQueryRpcPermissions,
  oauthGrantSyncCommand,
} from "#rpc/oauth-grant-access.ts";

const grantedQueryRpcs = [...AppRpcs.requests.keys()].flatMap((tag) =>
  Option.match(oauthGrantQueryRpcPermissions(tag), {
    onNone: () => [],
    onSome: (permissions) => [[tag, permissions] as const],
  })
);

const grantedSyncCommands = SyncCommand.members.filter((command) =>
  Option.isSome(oauthGrantSyncCommand(command.tag))
);

describe("OAuth grant access", () => {
  it("lets a grant call only these Query RPCs", () => {
    expect(grantedQueryRpcs.map(([tag]) => tag).toSorted()).toStrictEqual([
      "activity/list",
      "budget/list-project-burns",
      "client/list",
      "project/list",
      "spend/list",
      "time-entry/list",
      "workspace-member/get-self",
      "workspace-member/list",
    ]);
  });

  it("lets a grant push only these Sync Commands", () => {
    expect(grantedSyncCommands.map((command) => command.tag)).toStrictEqual([
      "time-entry/CreateTimeEntry",
      "time-entry/UpdateTimeEntry",
    ]);
  });

  it.each(grantedQueryRpcs)("an OAuth scope grants %s", (_, permissions) => {
    expect(Option.isSome(requiredOauthScope(permissions))).toBe(true);
  });

  it.each(grantedSyncCommands.map((command) => [command.tag, command]))(
    "%s is not a delete, and an OAuth scope grants it",
    (tag, command) => {
      expect(tag).not.toMatch(/\/Delete/u);
      expect(
        Option.isSome(requiredOauthScope(command.access.permissions))
      ).toBe(true);
    }
  );
});
