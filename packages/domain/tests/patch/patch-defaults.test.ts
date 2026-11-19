import { describe, expect, it } from "@effect/vitest";

import { ActivityPatch } from "#activity/activity.ts";
import { BillingSettingsPatch } from "#billing/billing-settings.ts";
import { ClientPatch } from "#client/client.ts";
import { UserPreferencesPatch } from "#identity/user-preferences.ts";
import { ProjectPatch } from "#project/project.ts";
import { SpendPatch } from "#spend/spend.ts";
import { TimeEntryPatch } from "#time-entry/time-entry.ts";
import { WorkspaceMemberPatch } from "#workspace-member/workspace-member.ts";
import { WorkspacePatch } from "#workspace/workspace.ts";

// A Patch built from entity fields can inherit a constructor default, and an empty update would then reset that field.
describe("Patch schemas", () => {
  it.each([
    ["ActivityPatch", ActivityPatch],
    ["BillingSettingsPatch", BillingSettingsPatch],
    ["ClientPatch", ClientPatch],
    ["ProjectPatch", ProjectPatch],
    ["SpendPatch", SpendPatch],
    ["TimeEntryPatch", TimeEntryPatch],
    ["UserPreferencesPatch", UserPreferencesPatch],
    ["WorkspaceMemberPatch", WorkspaceMemberPatch],
    ["WorkspacePatch", WorkspacePatch],
  ])("%s adds no field to an empty patch", (_name, Patch) => {
    expect(Patch.make({})).toStrictEqual({});
  });
});
