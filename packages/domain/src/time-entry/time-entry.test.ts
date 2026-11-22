import { describe, expect, it } from "@effect/vitest";
import { generateUuid, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { DateTime, Option } from "effect";

import { CreateTimeEntryCommand, UpdateTimeEntryCommand } from "./commands.ts";
import type { TimeEntryInterval } from "./time-entry.ts";

const nine = DateTime.makeUnsafe("2026-10-19T09:00:00Z");

const ten = DateTime.makeUnsafe("2026-10-19T10:00:00Z");

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const timeEntryId = TimeEntryId.make(generateUuid());

const commandsTake = (interval: TimeEntryInterval) => ({
  create: Option.isSome(
    CreateTimeEntryCommand.makeOption({
      input: { workspaceMemberId, interval },
    })
  ),
  update: Option.isSome(
    UpdateTimeEntryCommand.makeOption({
      input: { id: timeEntryId, patch: { interval } },
    })
  ),
});

describe("Time Entry interval", () => {
  it.each([
    ["a stop after the start", { startedAt: nine, stoppedAt: ten }],
    ["a zero-length interval", { startedAt: nine, stoppedAt: nine }],
  ] as const)("Commands take %s", (_name, interval) => {
    expect(commandsTake(interval)).toStrictEqual({
      create: true,
      update: true,
    });
  });

  it("no Command takes a stop before the start", () => {
    expect(commandsTake({ startedAt: ten, stoppedAt: nine })).toStrictEqual({
      create: false,
      update: false,
    });
  });
});
