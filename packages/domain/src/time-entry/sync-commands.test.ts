import { describe, expect, it } from "@effect/vitest";
import { generateUuid, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import type * as TimeRange from "@recount/kernel/time-range";
import { DateTime, Option } from "effect";

import {
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "./sync-commands.ts";

const nine = DateTime.makeUnsafe("2026-10-19T09:00:00Z");

const ten = DateTime.makeUnsafe("2026-10-19T10:00:00Z");

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const timeEntryId = TimeEntryId.make(generateUuid());

const commandsTake = (interval: TimeRange.TimeRange) => ({
  create: Option.isSome(
    CreateTimeEntryCommand.makeOption({
      workspaceMemberId,
      interval,
    })
  ),
  update: Option.isSome(
    UpdateTimeEntryCommand.makeOption({
      timeEntryId,
      patch: { interval },
    })
  ),
});

describe("Time Entry interval", () => {
  it.each([
    ["a stop after the start", { start: nine, end: ten }],
    ["a zero-length interval", { start: nine, end: nine }],
  ] as const)("Commands take %s", (_, interval) => {
    expect(commandsTake(interval)).toStrictEqual({
      create: true,
      update: true,
    });
  });

  it("no Command takes a stop before the start", () => {
    expect(commandsTake({ start: ten, end: nine })).toStrictEqual({
      create: false,
      update: false,
    });
  });
});
